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
