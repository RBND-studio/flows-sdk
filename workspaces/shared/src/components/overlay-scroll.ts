import { getRenderedParent } from "./rendered-tree";

/** Firefox can send the lines of a mouse wheel instead of pixels. */
const LINE_HEIGHT = 16;

const isScrollable = (overflow: string): boolean => overflow === "auto" || overflow === "scroll";

/** `hidden` locks the page for the user, but not for `scrollBy`. */
const isPageLocked = (direction: "overflowX" | "overflowY"): boolean =>
  [document.documentElement, document.body].some((element) =>
    ["hidden", "clip"].includes(getComputedStyle(element)[direction]),
  );

const getElementBelow = (
  overlay: Element,
  x: number,
  y: number,
  root: Document | ShadowRoot = document,
): Element | undefined => {
  const element = root
    .elementsFromPoint(x, y)
    .find((candidate) => candidate.getRootNode() === root && !overlay.contains(candidate));
  const inner = element?.shadowRoot && getElementBelow(overlay, x, y, element.shadowRoot);
  return inner ?? element;
};

/**
 * Scrolls the first element that can move in each direction, starting with `start`. Returns `false`
 * when only the page itself is left: the browser scrolls that, except after it was prevented once.
 */
const scrollFrom = (
  start: Element | undefined,
  { x, y }: { x: number; y: number },
  isPrevented = false,
): boolean => {
  let element = start ?? null;
  let hasMoved = isPrevented;
  while (element && element !== document.scrollingElement && (x || y)) {
    const { overflowX, overflowY } = getComputedStyle(element);
    const { scrollLeft, scrollTop } = element;
    element.scrollBy({
      left: isScrollable(overflowX) ? x : 0,
      top: isScrollable(overflowY) ? y : 0,
      behavior: "instant",
    });
    if (element.scrollLeft !== scrollLeft) {
      x = 0;
      hasMoved = true;
    }
    if (element.scrollTop !== scrollTop) {
      y = 0;
      hasMoved = true;
    }
    element = getRenderedParent(element);
  }
  if (hasMoved && (x || y))
    window.scrollBy({
      left: isPageLocked("overflowX") ? 0 : x,
      top: isPageLocked("overflowY") ? 0 : y,
      behavior: "instant",
    });
  return hasMoved;
};

const handleWheel = (event: WheelEvent): void => {
  // Zooms the page
  if (event.ctrlKey) return;
  const pixels = [1, LINE_HEIGHT, window.innerHeight][event.deltaMode] ?? 1;
  const below = getElementBelow(event.currentTarget as Element, event.clientX, event.clientY);
  const hasMoved = scrollFrom(below, { x: event.deltaX * pixels, y: event.deltaY * pixels });
  if (hasMoved && event.cancelable) event.preventDefault();
};

interface Swipe {
  clientX: number;
  clientY: number;
  /** The element below the finger when the swipe started. Set once the swipe is prevented. */
  below?: Element;
}
let swipe: Swipe | undefined;

export const startSwipe = ({ touches }: Partial<TouchEvent>): void => {
  const [touch, secondTouch] = Array.from(touches ?? []);
  // Two fingers zoom the page
  swipe = touch && !secondTouch ? { clientX: touch.clientX, clientY: touch.clientY } : undefined;
};
const handleTouchMove = (event: TouchEvent): void => {
  const touch = event.touches[0];
  if (!swipe || !touch) return;
  const { clientX, clientY } = swipe;
  const distance = { x: clientX - touch.clientX, y: clientY - touch.clientY };
  if (!distance.x && !distance.y) return;

  const below = swipe.below ?? getElementBelow(event.currentTarget as Element, clientX, clientY);
  // The browser doesn't scroll anymore once a move is prevented, so it gets the whole swipe or nothing
  const hasMoved = scrollFrom(below, distance, Boolean(swipe.below));
  swipe = hasMoved ? { clientX: touch.clientX, clientY: touch.clientY, below } : undefined;
  if (hasMoved && event.cancelable) event.preventDefault();
};

/**
 * Scrolls elements of the page below the overlay. The browser doesn't, because they aren't parents
 * of the overlay: it only scrolls the page itself.
 */
export const addOverlayScroll = (overlay: HTMLElement): void => {
  overlay.addEventListener("wheel", handleWheel, { passive: false });
  overlay.addEventListener("touchmove", handleTouchMove, { passive: false });
};
export const removeOverlayScroll = (overlay: HTMLElement): void => {
  overlay.removeEventListener("wheel", handleWheel);
  overlay.removeEventListener("touchmove", handleTouchMove);
};
