/**
 * Listens to clicks that can start a tour or survey, returns the cleanup.
 *
 * The capture phase comes before the listeners of the page, which can remove the clicked element.
 * `<html>` always comes after `document`, where `TourController` checks the steps that wait for a
 * click. On the same element, the order would depend on which effect ran last. Then a click could
 * finish the first step of the tour that it starts, or get lost when React replaces a listener.
 */
export const listenToTriggerClicks = (listener: (event: MouseEvent) => void): (() => void) => {
  const { documentElement } = document;
  documentElement.addEventListener("click", listener, true);
  return () => {
    documentElement.removeEventListener("click", listener, true);
  };
};
