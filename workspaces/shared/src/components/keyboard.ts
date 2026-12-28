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
