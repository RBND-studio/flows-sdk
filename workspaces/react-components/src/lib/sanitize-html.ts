import {
  createHtmlSanitizer,
  markComponentsSanitizeHtml,
  type SanitizeHtmlOptions,
} from "@flows/shared";
import DOMPurify from "dompurify";

const sanitize = createHtmlSanitizer(DOMPurify);

// Lets `@flows/react` know that this version applies `htmlAllowlist` and `allowedLinkDomains`
markComponentsSanitizeHtml();

/**
 * Sanitizes HTML from Flows with the same rules as the built-in components: the `htmlAllowlist` and
 * `allowedLinkDomains` options set in `FlowsProvider`, unless `options` overrides them.
 *
 * Use it in your own components for every string from Flows that you render as HTML. Without it,
 * content from Flows can run scripts in your app.
 *
 * Returns an empty string where HTML can't be sanitized, for example during server rendering.
 *
 * @example
 * ```tsx
 * import { sanitizeHtml } from "@flows/react-components/utils";
 *
 * const Banner = (props) => <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(props.body) }} />;
 *
 * // Your own rules for this component
 * sanitizeHtml(props.body, { htmlAllowlist: "strict" });
 * ```
 */
export const sanitizeHtml = (html: string, options?: SanitizeHtmlOptions): string =>
  sanitize(html, options);
