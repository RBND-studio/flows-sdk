import type { TooltipScrollPosition } from "../types";

export const tooltipScrollPositionToScrollLogicalPosition = (
  scrollPosition?: TooltipScrollPosition,
): ScrollLogicalPosition | undefined => {
  if (scrollPosition === "top") return "start";
  if (scrollPosition === "bottom") return "end";
  if (scrollPosition === "center") return "center";
  if (scrollPosition === "nearest") return "nearest";
};

/**
 * Chromium scrolls for up to 1.5 seconds, and a busy page needs longer. A target without a box, like
 * in a closed menu, never gets into view.
 */
const SCROLL_TIMEOUT = 3000;

export const tooltipScrollToTarget = ({
  blockScrollPosition,
  reference,
  onTargetInView,
  onTimeout,
}: {
  reference: Element;
  blockScrollPosition: ScrollLogicalPosition;
  onTargetInView: () => void;
  onTimeout: () => void;
}): (() => void) => {
  const scrollTargetClassName = "flows_basicsV2_tooltip_scroll_target";
  reference.classList.add(scrollTargetClassName);
  reference.scrollIntoView({
    behavior: "smooth",
    block: blockScrollPosition,
  });

  const timeout = setTimeout(onTimeout, SCROLL_TIMEOUT);

  const cleanup = () => {
    clearTimeout(timeout);
    observer.disconnect();
    reference.classList.remove(scrollTargetClassName);
  };

  const observer = new IntersectionObserver(
    (entries) => {
      const entry = entries.at(0);
      if (entry?.isIntersecting) {
        onTargetInView();
        cleanup();
      }
    },
    { threshold: 0 },
  );
  observer.observe(reference);

  return cleanup;
};
