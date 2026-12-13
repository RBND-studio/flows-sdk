import { sanitizeHtml as sanitizeHtmlFromSdk } from "@flows/react/sanitize";
import { markComponentsSanitizeHtml } from "@flows/shared";

// Lets `@flows/react` know that this version applies `htmlAllowlist` and `allowedLinkDomains`
markComponentsSanitizeHtml();

// A local binding, not a re-export: the components import it from here, so bundlers keep this
// module and the call above
export const sanitizeHtml = sanitizeHtmlFromSdk;
