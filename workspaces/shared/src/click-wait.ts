import type { Block } from "./types";

const pendingClickWaits = new Map<string, () => void>();

/** Whether the current click ends the tour. A tour that the click starts doesn't interrupt it. */
export const isFinishingTour = (tourBlock: Block, currentIndex: number | undefined): boolean =>
  pendingClickWaits.has(tourBlock.id) && currentIndex === (tourBlock.tourBlocks?.length ?? 0) - 1;

/** Everything that ends a step calls this, so a click on a button of the step counts only once. */
export const cancelClickWait = (tourBlockId: string): void => {
  pendingClickWaits.get(tourBlockId)?.();
  pendingClickWaits.delete(tourBlockId);
};

/**
 * Finishes a step that waits for a click, once the listeners of the page are done. When the step
 * waits for an element around its own component, the click can be on a button of the step. Then only
 * the button counts.
 */
export const finishClickWait = (tourBlockId: string, event: Event, finish: () => void): void => {
  cancelClickWait(tourBlockId);
  const end = (): void => {
    cancelClickWait(tourBlockId);
    finish();
  };
  const handleClick = (current: Event): void => {
    if (current === event) end();
  };
  window.addEventListener("click", handleClick);
  // The page can stop the event before it gets to the window
  const timeout = setTimeout(end);
  pendingClickWaits.set(tourBlockId, () => {
    window.removeEventListener("click", handleClick);
    clearTimeout(timeout);
  });
};
