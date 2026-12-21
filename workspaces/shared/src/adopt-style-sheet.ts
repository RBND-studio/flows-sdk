/**
 * Adds CSS to the document or shadow root `element` is in, as a constructed stylesheet, which a
 * Content Security Policy without `'unsafe-inline'` allows, unlike a `<style>` element. CSP doesn't
 * check constructed stylesheets, so pass only static CSS, never data from the API. Call it once
 * `element` is connected. Returns a function that removes the CSS again. Browsers without
 * constructed stylesheets (Safari before 16.4) get no CSS.
 */
export const adoptStyleSheet = (cssText: string, element: Element): (() => void) => {
  if (!("adoptedStyleSheets" in Document.prototype)) return () => undefined;

  const rootNode = element.getRootNode();
  const root = rootNode instanceof ShadowRoot ? rootNode : document;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(cssText);
  root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
  return () => {
    root.adoptedStyleSheets = root.adoptedStyleSheets.filter((s) => s !== sheet);
  };
};
