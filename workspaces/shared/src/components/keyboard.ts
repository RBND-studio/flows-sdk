interface EscapeLayer {
  /** Elements of the component, the focus has to be inside them or nowhere */
  getElements: () => (Element | null | undefined)[];
  /** Undefined or not a function while the component can't be closed */
  getClose: () => unknown;
}

const escapeLayers: EscapeLayer[] = [];

const isFilledField = (element: Node): boolean =>
  (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement) &&
  !!element.value;

const handleEscape = (event: KeyboardEvent): void => {
  if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return;
  // Holding the key would close one component after the other
  if (event.repeat) return;
  const target = event.target as Node;
  // There, Escape can also dismiss a suggestion of the system, and closing would lose the text
  if (isFilledField(target)) return;
  const isNothingFocused = target === document.body || target === document.documentElement;

  for (const { getElements, getClose } of [...escapeLayers].reverse()) {
    const elements = getElements().filter((element) => !!element);
    const close = getClose();
    if (!elements.length || typeof close !== "function") continue;
    if (!isNothingFocused && !elements.some((element) => element.contains(target))) continue;
    event.preventDefault();
    close();
    return;
  }
};

/**
 * Closes the component with Escape. Only the newest component reacts, and none does while the focus is
 * in the customer's page, where Escape can belong to something else.
 */
export const closeOnEscape = (layer: EscapeLayer): (() => void) => {
  if (!escapeLayers.length) document.addEventListener("keydown", handleEscape);
  escapeLayers.push(layer);
  return () => {
    const index = escapeLayers.indexOf(layer);
    if (index !== -1) escapeLayers.splice(index, 1);
    if (!escapeLayers.length) document.removeEventListener("keydown", handleEscape);
  };
};

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Moves the focus into the dialog. The returned function moves it back to where it was. */
export const moveFocusToDialog = (dialog: HTMLElement): (() => void) => {
  const previous = document.activeElement;
  dialog.focus({ preventScroll: true });
  return () => {
    const current = document.activeElement;
    const isFocusElsewhere = current && current !== document.body && !dialog.contains(current);
    if (isFocusElsewhere) return;
    if (previous instanceof HTMLElement && previous.isConnected)
      previous.focus({ preventScroll: true });
  };
};

/** Keeps Tab inside the dialog. */
export const keepFocusInDialog = (dialog: HTMLElement, event: KeyboardEvent): void => {
  if (event.key !== "Tab") return;
  const focusable = dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (!first || !last) return;

  const active = document.activeElement;
  if (event.shiftKey && (active === first || active === dialog)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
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
