import { clamp } from "es-toolkit";

let replacedOverlays = 0;

/** Whether an overlay went away just now, so the page looks as if it was still there. */
export const isOverlayReplaced = (): boolean => replacedOverlays > 0;

/**
 * Creates a ref callback for the overlay of a component. Every step of a tour brings its own
 * overlay. One that comes right after another doesn't fade in, otherwise the page would get bright
 * for a moment.
 */
export const createOverlayRef = (): ((overlay?: Element | null) => void) => {
  let current: Element | null = null;
  let last: Element | null = null;

  return (overlay) => {
    if (overlay) {
      // The same element comes back when it's moved in the page and in React's strict mode
      if (overlay !== last && isOverlayReplaced() && overlay instanceof HTMLElement)
        overlay.style.animation = "none";
      current = overlay;
      last = overlay;
      return;
    }
    if (!current) return;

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

/** Puts the overlay of a tooltip around its target. */
export const positionOverlay = (
  overlay: HTMLElement,
  reference: { getBoundingClientRect: () => Pick<DOMRect, "top" | "left" | "width" | "height"> },
): void => {
  const { top, left, width, height } = reference.getBoundingClientRect();
  const visibleTop = clamp(top, -height - MAX_DISTANCE, window.innerHeight + MAX_DISTANCE);
  const visibleLeft = clamp(left, -width - MAX_DISTANCE, window.innerWidth + MAX_DISTANCE);
  overlay.style.top = `${visibleTop}px`;
  overlay.style.left = `${visibleLeft}px`;
  overlay.style.width = `${width}px`;
  overlay.style.height = `${height}px`;
};
