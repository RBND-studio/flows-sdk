const updateContentHeight = (content: HTMLElement): void => {
  content.style.setProperty("--flows-content-height", `${content.scrollHeight}px`);
};

/** Keeps the height that a checklist item expands to in step with its content. */
export const trackContentHeight = (contents: Iterable<HTMLElement>): (() => void) => {
  const observer =
    typeof ResizeObserver === "undefined"
      ? undefined
      : new ResizeObserver((entries) => {
          for (const { target } of entries)
            if (target.parentElement) updateContentHeight(target.parentElement);
        });
  for (const content of contents) {
    updateContentHeight(content);
    if (content.firstElementChild) observer?.observe(content.firstElementChild);
  }
  return () => {
    observer?.disconnect();
  };
};
