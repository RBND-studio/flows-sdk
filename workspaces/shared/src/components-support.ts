import { log } from "./log";

interface FlowsWindow {
  __flows_htmlAllowlist?: unknown;
  __flows_allowedLinkDomains?: unknown;
  __flows_componentsSanitizeHtml?: boolean;
}

/**
 * Called by the components packages that apply the `htmlAllowlist` and `allowedLinkDomains` options.
 */
export const markComponentsSanitizeHtml = (): void => {
  if (typeof window === "undefined") return;
  (window as unknown as FlowsWindow).__flows_componentsSanitizeHtml = true;
};

let warned = false;

/**
 * Warns once when a built-in component renders with the `htmlAllowlist` or `allowedLinkDomains`
 * option set, but the components package is older than these options and ignores them.
 *
 * @param component - name of the component that renders the block
 * @param componentsPackage - `@flows/react-components` or `@flows/js-components`
 */
export const warnIfComponentsIgnoreContentOptions = (
  component: string,
  componentsPackage: string,
): void => {
  if (warned || typeof window === "undefined" || !component.startsWith("BasicsV2")) return;
  const flowsWindow = window as unknown as FlowsWindow;
  // Older components packages render like `"deprecated"` already
  const optionsSet =
    (flowsWindow.__flows_htmlAllowlist !== undefined &&
      flowsWindow.__flows_htmlAllowlist !== "deprecated") ||
    (flowsWindow.__flows_allowedLinkDomains !== undefined &&
      flowsWindow.__flows_allowedLinkDomains !== null);
  // `=== true`: HTML from an older components package can keep `id`, and an element with this id
  // would make the property truthy (DOM clobbering)
  if (!optionsSet || flowsWindow.__flows_componentsSanitizeHtml === true) return;
  warned = true;
  log.warn(
    `"${component}" doesn't apply the htmlAllowlist and allowedLinkDomains options. If it comes from ${componentsPackage}, update ${componentsPackage} to the version released together with this version of Flows. If it's your own component, render HTML with sanitizeHtml from ${componentsPackage === "@flows/react-components" ? "@flows/react" : "@flows/js"}/sanitize.`,
  );
};
