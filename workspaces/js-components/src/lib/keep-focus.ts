/**
 * The browser takes the focus away from an element that is moved in the page. Call this before an
 * update that can move children of the container, and the returned function after it.
 */
export const keepFocus = (container: Element): (() => void) => {
  const focused = document.activeElement;
  return () => {
    const isFocusLost = document.activeElement === document.body;
    if (isFocusLost && focused instanceof HTMLElement && container.contains(focused))
      focused.focus({ preventScroll: true });
  };
};
