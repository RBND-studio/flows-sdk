import { clamp } from "es-toolkit";
import { addOverlayScroll, removeOverlayScroll, startSwipe } from "./overlay-scroll";

let replacedOverlays = 0;

/** Whether an overlay went away just now, so the page looks as if it was still there. */
export const isOverlayReplaced = (): boolean => replacedOverlays > 0;

const overlays = new Set<HTMLElement>();
const blockedClickListeners = new Set<(event: MouseEvent) => void>();

/**
 * Events of a press on an overlay. `pointerup` and `mouseup` aren't here, because they can end a drag
 * that started on the page.
 */
const PRESS_EVENTS = [
  "pointerdown",
  "mousedown",
  "touchstart",
  "touchend",
  "click",
  "auxclick",
  "dblclick",
  "contextmenu",
] as const;

/**
 * Hides a press on an overlay from the page, so it doesn't close a menu that the page closes with a
 * press outside. `window` in the capture phase comes before the listeners on `document`.
 */
const blockPress = (event: Event): void => {
  if (!event.composedPath().some((element) => overlays.has(element as HTMLElement))) return;
  event.stopImmediatePropagation();
  if (event.type === "touchstart") startSwipe(event as TouchEvent);
  // Keeps the focus where it is
  if (event.type === "mousedown") event.preventDefault();
  if (event.type === "click")
    blockedClickListeners.forEach((listener) => {
      listener(event as MouseEvent);
    });
};

export const isOverlayShown = (overlay: HTMLElement | null): boolean =>
  overlay !== null && overlay.style.display !== "none";

/** Whether the element is above the other one. Components have the same `z-index`. */
export const isOnTop = (element: Element, other: Element): boolean =>
  Boolean(other.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING);

/**
 * Only the top overlay blocks the page, because the ones below it cover its target. With
 * `data-blocking="false"` it belongs to a component that the user can't leave. Then no overlay blocks,
 * the component can cover the buttons of the ones below.
 */
export const updateBlockingOverlay = (): void => {
  let top: HTMLElement | undefined;
  overlays.forEach((overlay) => {
    if (isOverlayShown(overlay) && (!top || isOnTop(overlay, top))) top = overlay;
  });
  overlays.forEach((overlay) => {
    const isBlocking = overlay === top && overlay.dataset.blocking !== "false";
    overlay.style.setProperty("--flows-overlay-pointerEvents", isBlocking ? "auto" : "none");
  });
};

const addOverlay = (overlay: HTMLElement): void => {
  if (!overlays.size)
    PRESS_EVENTS.forEach((type) => {
      window.addEventListener(type, blockPress, true);
    });
  overlays.add(overlay);
  addOverlayScroll(overlay);
  // Lit calls the ref before it puts the element into the page
  queueMicrotask(updateBlockingOverlay);
};
const removeOverlay = (overlay: HTMLElement): void => {
  overlays.delete(overlay);
  removeOverlayScroll(overlay);
  updateBlockingOverlay();
  if (!overlays.size)
    PRESS_EVENTS.forEach((type) => {
      window.removeEventListener(type, blockPress, true);
    });
};

/** Listens to clicks in the window, also to the ones on an overlay that the page doesn't get. */
export const listenToAllClicks = (listener: (event: MouseEvent) => void): (() => void) => {
  window.addEventListener("click", listener);
  blockedClickListeners.add(listener);
  return () => {
    window.removeEventListener("click", listener);
    blockedClickListeners.delete(listener);
  };
};

/**
 * Creates a ref callback for the overlay of a component. The page doesn't get clicks on the overlay.
 *
 * Every step of a tour brings its own overlay. One that comes right after another doesn't fade in,
 * otherwise the page would get bright for a moment.
 */
export const createOverlayRef = (): ((overlay?: Element | null) => void) => {
  let current: HTMLElement | null = null;
  let last: HTMLElement | null = null;

  return (overlay) => {
    if (overlay instanceof HTMLElement) {
      // The same element comes back when it's moved in the page and in React's strict mode
      if (overlay !== last && isOverlayReplaced()) overlay.style.animation = "none";
      if (current) removeOverlay(current);
      addOverlay(overlay);
      current = overlay;
      last = overlay;
      return;
    }
    if (!current) return;

    removeOverlay(current);
    current = null;
    replacedOverlays += 1;
    // The next overlay can come one frame later
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        replacedOverlays -= 1;
      });
    });
  };
};

/**
 * The dark area is a shadow around the target that reaches 9999px. For a target farther away, the
 * overlay waits at this distance from the window, so the shadow still covers the whole page.
 */
const MAX_DISTANCE = 1000;

/**
 * Puts the overlay of a tooltip around its target, where the page still gets clicks. It's hidden
 * while the target has no box, like an item of a closed menu, so it doesn't block the page.
 */
export const positionOverlay = (
  overlay: HTMLElement,
  reference: {
    getBoundingClientRect: () => Pick<DOMRect, "top" | "left" | "width" | "height">;
    getClientRects?: () => { length: number };
  },
): void => {
  const isShown = reference.getClientRects?.().length !== 0;
  if (isShown !== isOverlayShown(overlay)) {
    overlay.style.display = isShown ? "" : "none";
    updateBlockingOverlay();
  }
  const { top, left, width, height } = reference.getBoundingClientRect();
  const visibleTop = clamp(top, -height - MAX_DISTANCE, window.innerHeight + MAX_DISTANCE);
  const visibleLeft = clamp(left, -width - MAX_DISTANCE, window.innerWidth + MAX_DISTANCE);
  overlay.style.top = `${visibleTop}px`;
  overlay.style.left = `${visibleLeft}px`;
  overlay.style.width = `${width}px`;
  overlay.style.height = `${height}px`;

  // The light area is larger than the target by this margin
  const padding = -parseFloat(getComputedStyle(overlay, "::after").marginTop) || 0;
  const lightArea = {
    top: visibleTop - padding,
    right: visibleLeft + width + padding,
    bottom: visibleTop + height + padding,
    left: visibleLeft - padding,
  };
  Object.entries(lightArea).forEach(([side, value]) => {
    overlay.style.setProperty(`--flows-overlay-${side}`, `${value}px`);
  });
};
