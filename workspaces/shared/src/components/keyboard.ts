import { isOnTop } from "./overlay";

export interface DialogFocus {
  /** Remembers where the focus was when the user moves it into a dialog that didn't take it. */
  handleFocusIn: (event: { currentTarget: unknown; relatedTarget: unknown }) => void;
  /** Moves the focus into the dialog. */
  take: (dialog: HTMLElement) => void;
  /** Moves the focus back to where it was on the page. */
  restore: () => void;
}

/** The focus of a dialog. All modal steps of a tour share one dialog. */
export const createDialogFocus = (): DialogFocus => {
  let current: HTMLElement | null = null;
  let previous: Element | null = null;

  const getPageFocus = (dialog: HTMLElement): Element | null => {
    const { activeElement } = document;
    return activeElement === document.body || dialog.contains(activeElement) ? null : activeElement;
  };

  return {
    handleFocusIn: ({ currentTarget, relatedTarget }) => {
      if (current || !(currentTarget instanceof Node) || !(relatedTarget instanceof Element))
        return;
      if (!currentTarget.contains(relatedTarget)) previous = relatedTarget;
    },
    take: (dialog) => {
      previous = getPageFocus(dialog) ?? previous;
      current = dialog;
      dialog.focus({ preventScroll: true });
    },
    restore: () => {
      const hasFocus = current && !getPageFocus(current);
      if (hasFocus && previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true });
      current = null;
      previous = null;
    },
  };
};

const RADIO_STEPS: Record<string, number | undefined> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

/**
 * Moves the focus between the options of a radio group with arrow keys. It doesn't select them,
 * because an answer can take the user to the next question.
 */
export const moveRadioFocus = (group: HTMLElement, event: KeyboardEvent): void => {
  const step = RADIO_STEPS[event.key];
  // With a modifier it's a shortcut of the browser, like Alt+Left to go back
  if (!step || event.altKey || event.ctrlKey || event.metaKey) return;
  const radios = Array.from(group.querySelectorAll<HTMLElement>('[role="radio"]'));
  const index = radios.findIndex((radio) => radio === document.activeElement);
  if (index === -1) return;
  event.preventDefault();
  radios[(index + step + radios.length) % radios.length]?.focus();
};

export interface ClosableComponent {
  /** The outermost element, `null` while the component shows nothing. */
  getElement: () => Element | null;
  hasOverlay: () => boolean;
  /** Part of the page, so every overlay is above it. */
  isInline?: boolean;
  /** Not a function when the user can't close the component. Block data can have a string here. */
  getClose: () => unknown;
}

const closableComponents = new Set<ClosableComponent>();

const isAbove = (
  [component, element]: [ClosableComponent, Element],
  [otherComponent, otherElement]: [ClosableComponent, Element],
): boolean => {
  if (component.isInline !== otherComponent.isInline) return !component.isInline;
  return isOnTop(element, otherElement);
};

/** The browser closes these with Escape. They are above everything else on the page. */
const TOP_LAYER_SELECTORS = [
  "dialog:modal",
  '[popover]:not([popover="manual"]):popover-open',
] as const;
const isBelowTopLayer = (element: Element): boolean =>
  TOP_LAYER_SELECTORS.some((selector) => {
    try {
      return Array.from(document.querySelectorAll(selector)).some(
        (layer) => !layer.contains(element),
      );
    } catch {
      // Older browsers don't know these selectors
      return false;
    }
  });

/** Escape does nothing in these components, it would lose the answers of a survey. */
const FOCUS_IN_OTHER_COMPONENT = [
  ".flows_basicsV2_survey_popover",
  ".flows_basicsV2_hint_tooltip",
  ".flows_basicsV2_floating_checklist",
]
  .map((selector) => `${selector}:focus-within`)
  .join();

const handleEscape = (event: KeyboardEvent): void => {
  // Escape also cancels the input of an IME
  if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || event.repeat) return;

  let top: [ClosableComponent, Element] | undefined;
  closableComponents.forEach((component) => {
    const element = component.getElement();
    if (!element || !(component.hasOverlay() || element.matches(":focus-within"))) return;
    if (!top || isAbove([component, element], top)) top = [component, element];
  });
  if (!top) return;

  const [component, element] = top;
  const focusedComponent = document.querySelector(FOCUS_IN_OTHER_COMPONENT);
  if (focusedComponent && isOnTop(focusedComponent, element)) return;
  const close = component.getClose();
  if (typeof close !== "function" || isBelowTopLayer(element)) return;
  event.preventDefault();
  close();
};

/**
 * Closes the component with Escape while it has an overlay or the focus. When several components are
 * open, only the top one reacts. `window` in the bubble phase comes after the listeners of the page,
 * which can call `preventDefault` to keep the key for themselves.
 */
export const closeOnEscape = (component: ClosableComponent): (() => void) => {
  if (!closableComponents.size) window.addEventListener("keydown", handleEscape);
  closableComponents.add(component);
  return () => {
    closableComponents.delete(component);
    if (!closableComponents.size) window.removeEventListener("keydown", handleEscape);
  };
};
