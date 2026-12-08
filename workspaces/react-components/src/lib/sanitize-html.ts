import { createHtmlSanitizer } from "@flows/shared";
import DOMPurify from "dompurify";

const sanitize = createHtmlSanitizer(DOMPurify);

/**
 * Sanitize HTML from Flows with the `htmlAllowlist` set in `@flows/js` `init()` or `@flows/react`
 * `FlowsProvider`.
 */
export const sanitizeHtml = (html: string): string => sanitize(html, window.__flows_htmlAllowlist);
