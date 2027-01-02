/** The parent as the browser renders it: through slots, and out of shadow roots. */
export const getRenderedParent = (element: Element): Element | null => {
  const parent = element.assignedSlot ?? element.parentElement;
  if (parent) return parent;
  const root = element.getRootNode();
  return root instanceof ShadowRoot ? root.host : null;
};

export const isRenderedInside = (element: Element, container: Element): boolean => {
  for (let current: Element | null = element; current; current = getRenderedParent(current))
    if (current === container) return true;
  return false;
};

/** `querySelectorAll` that also looks into open shadow roots. */
export const querySelectorAllDeep = (
  selector: string,
  root: Document | ShadowRoot = document,
): Element[] => {
  const found = Array.from(root.querySelectorAll(selector));
  root.querySelectorAll("*").forEach(({ shadowRoot }) => {
    if (shadowRoot) found.push(...querySelectorAllDeep(selector, shadowRoot));
  });
  return found;
};
