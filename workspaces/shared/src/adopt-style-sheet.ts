/**
 * Adds CSS to the document or shadow root `element` is in, as a constructed stylesheet, which a
 * Content Security Policy without `'unsafe-inline'` allows, unlike a `<style>` element. Browsers
 * without constructed stylesheets get a `<style>` element. CSP doesn't check constructed
 * stylesheets, so pass only static CSS, never data from the API. Call it once `element` is
 * connected. Returns a function that removes the CSS again.
 */
export const adoptStyleSheet = (cssText: string, element: Element): (() => void) => {
  const rootNode = element.getRootNode();
  const root = rootNode instanceof ShadowRoot ? rootNode : document;

  if (
    !("adoptedStyleSheets" in Document.prototype) ||
    !("replaceSync" in CSSStyleSheet.prototype)
  ) {
    const style = document.createElement("style");
    style.textContent = cssText;
    (root instanceof ShadowRoot ? root : document.head).append(style);
    return () => {
      style.remove();
    };
  }

  const sheet = new CSSStyleSheet();
  sheet.replaceSync(cssText);
  root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
  return () => {
    root.adoptedStyleSheets = root.adoptedStyleSheets.filter((s) => s !== sheet);
  };
};
