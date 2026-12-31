export interface PressHold {
  /** Whether the user presses on the element, or the click of the press isn't handled yet. */
  isActive: () => boolean;
  /** Starts to listen to presses, returns the cleanup. */
  connect: () => () => void;
}

/** On a touch screen, the click can come this long after the finger is up. */
const MAX_CLICK_DELAY = 500;

/**
 * Tells a component when to stay as it is, because the user presses on it.
 *
 * Menus close as soon as a press outside of them starts. A tooltip that disappears together with its
 * target in a menu doesn't get the click, and a tooltip that shows the next step gets it for the
 * wrong step. This only listens, the page gets every event.
 */
export const createPressHold = (
  getElement: () => Element | null,
  onRelease: () => void,
): PressHold => {
  let isActive = false;
  let timeout: ReturnType<typeof setTimeout> | undefined;

  const release = (): void => {
    clearTimeout(timeout);
    if (!isActive) return;
    isActive = false;
    onRelease();
  };
  const releaseAfter = (delay: number): void => {
    clearTimeout(timeout);
    if (isActive) timeout = setTimeout(release, delay);
  };

  const isInside = (event: Event): boolean => {
    const element = getElement();
    return element !== null && event.composedPath().includes(element);
  };
  const handlePointerDown = (event: Event): void => {
    // Other buttons don't click
    if (!isInside(event) || (event as PointerEvent).button !== 0) {
      release();
      return;
    }
    clearTimeout(timeout);
    isActive = true;
  };
  const handleClick = (event: Event): void => {
    // The page can close a menu with a click from its own code during the press
    if (!isInside(event)) return;
    // The listeners of the element come after this one
    releaseAfter(0);
  };
  const listeners: [string, (event: Event) => void][] = [
    ["pointerdown", handlePointerDown],
    ["pointerup", () => releaseAfter(MAX_CLICK_DELAY)],
    ["click", handleClick],
    // No click comes after these
    ["pointercancel", release],
    ["contextmenu", release],
    ["dragstart", release],
  ];

  return {
    isActive: () => isActive,
    connect: () => {
      // `window` in the capture phase comes before the listeners of menus
      listeners.forEach(([type, listener]) => {
        window.addEventListener(type, listener, true);
      });
      return () => {
        clearTimeout(timeout);
        isActive = false;
        listeners.forEach(([type, listener]) => {
          window.removeEventListener(type, listener, true);
        });
      };
    },
  };
};
