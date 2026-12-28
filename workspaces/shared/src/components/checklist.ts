/** The content clips its first child, so only the child knows how much space it needs. */
const updateContentHeight = (inner: Element): void => {
  if (!(inner instanceof HTMLElement)) return;
  inner.parentElement?.style.setProperty("--flows-content-height", `${inner.offsetHeight}px`);
};

/** Keeps the height that a checklist item expands to in step with its content. */
export const trackContentHeight = (contents: Iterable<HTMLElement>): (() => void) => {
  const observer =
    typeof ResizeObserver === "undefined"
      ? undefined
      : new ResizeObserver((entries) => {
          for (const { target } of entries) updateContentHeight(target);
        });
  for (const { firstElementChild: inner } of contents) {
    if (!inner) continue;
    updateContentHeight(inner);
    observer?.observe(inner);
  }
  return () => {
    observer?.disconnect();
  };
};
