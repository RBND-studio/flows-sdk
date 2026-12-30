import type {
  AllowedLinkDomains,
  CustomFetch,
  HtmlAllowlist,
  LanguageOption,
  OnNavigate,
  UserProperties,
} from "@flows/shared";

export interface FlowsOptions {
  /**
   * Your organization ID. Find this in Settings \> General.
   */
  organizationId: string;
  /**
   * The environment key. Find this in Settings \> Environments.
   */
  environment: string;
  /**
   * Unique ID used to identify the user.
   */
  userId: string;
  /**
   * HMAC signature of `userId`, used to verify the user's identity. Learn more about [identity verification](https://flows.sh/docs/sdk/identity-verification).
   *
   * Compute it on your backend as a hex encoded HMAC-SHA256 of `userId`, keyed with a secret from Settings > Environments. Never expose the secret to the browser.
   *
   * Required once identity verification is enforced for the environment. While it is not enforced, an incorrect signature is reported as a console warning and requests still succeed.
   *
   * @example
   * ```ts
   * // On your backend
   * const signature = crypto.createHmac("sha256", process.env.FLOWS_SECRET).update(userId).digest("hex");
   * ```
   */
  signature?: string;
  /**
   * Object with custom [user properties](https://flows.sh/docs/users/properties). Values can be string, number, boolean, or date.
   */
  userProperties?: UserProperties;
  /**
   * Custom API URL useful when using proxy to send Flows requests through your own domain.
   */
  apiUrl?: string;
  /**
   * Custom fetch implementation useful when you need to customize api requests with custom headers, credentials, etc.
   */
  customFetch?: CustomFetch;
  /**
   * Language used to enable [localization](https://flows.sh/docs/localization). Based on the set language, the correct translation for the block data will be selected.
   * - `disabled` (default) - The user will be served content in the default language group of your organization.
   * - `automatic` - Automatically detect the user's language and use the matching language group. The language is determined by the `Navigator.language` property in the browser.
   * - Manual - A specific language string, e.g. `en-US`, `fr-FR`, etc. This will use the matching language group for the specified language. See [https://www.localeplanet.com/icu/](https://www.localeplanet.com/icu/) for a full list of supported languages.
   * @default `disabled`
   */
  language?: LanguageOption;
  /**
   * Enables the debug panel. Can be also invoked by pressing `Cmd + Option + Shift + F` on Mac or `Ctrl + Alt + Shift + F` on Windows/Linux.
   *
   * Disabled by default. Defaults to `true` when running on `localhost`.
   *
   * Passing `false` here will NOT disable the shortcut.
   */
  debug?: boolean;
  /**
   * Custom keyboard shortcut handler for opening and closing the debug panel.
   *
   * By default, the debug panel opens with `Cmd + Option + Shift + F` on Mac or `Ctrl + Alt + Shift + F` on Windows/Linux.
   *
   * Use this function to customize the shortcut or disable it entirely.
   *
   * @param event - The `keydown` keyboard event to evaluate
   * @returns `true` to open or close the debug panel, `false` to ignore the event
   *
   * @example
   * ```ts
   * // Disable debug panel shortcut
   * onDebugShortcut: () => false
   *
   * // Use custom shortcut
   * onDebugShortcut: (e) => {
   *   return e.ctrlKey && e.key === "c"
   * }
   * ```
   */
  onDebugShortcut?: (event: KeyboardEvent) => boolean;

  /**
   * Custom navigation handler for client-side navigation when using components from `@flows/js-components`.
   * Without this, every link click results in a full page reload.
   *
   * Expects a function from your router library (e.g. `navigateTo()` from Nuxt).
   * The function receives the `href` string and the `PointerEvent`.
   *
   * `onNavigate` is called for internal links (relative URLs) without `target="_blank"`:
   * - `/about` — internal, `onNavigate` is called
   * - `?search=test` — internal, `onNavigate` is called
   * - `https://example.com` — external URL, `onNavigate` is not called
   * - `/about` with `openInNew` — internal URL with `target="_blank"`, `onNavigate` is not called
   *
   * @example
   * ```ts
   * import { init } from "@flows/js";
   *
   * init({
   *   onNavigate: (href, event) => {
   *     // Prevent full page reload
   *     event.preventDefault();
   *     // Use your router's navigation method, e.g. navigateTo() from Nuxt
   *     navigateTo(href);
   *   }
   * });
   * ```
   */
  onNavigate?: OnNavigate;

  /**
   * HTML allowed in content from Flows: the title, body and description fields rendered by the
   * built-in components from `@flows/js-components`. Everything else is removed before rendering.
   * Your own components can apply the same rules with `sanitizeHtml` from `@flows/js/sanitize`.
   *
   * Presets:
   * - `"none"`: no HTML. Tags are removed, line breaks are kept and the text is shown as it is.
   * - `"strict"`: text formatting and links: `p`, `br`, `strong`, `b`, `em`, `i`, `u`, `s`, `span`,
   *   `h1` to `h6`, `ul`, `ol`, `li`, `blockquote`, `pre`, `code`, `hr`, `small`, `sub`, `sup`, `mark`,
   *   `del`, `ins`, `kbd`, and `a` with `href`, `target` and `rel`.
   * - `"default"`: `"strict"` plus `div`, `img` with `src`, `alt`, `width` and `height`, tables, and on
   *   every tag `title`, `role`, `aria-*` and inline `style`. Inline styles keep only text, color,
   *   spacing, border, size and flex or grid layout properties. Properties that move content out of
   *   the component (`position`, `transform`, `z-index`) or load resources (`url()`) are removed.
   * - `"relaxed"`: `"default"` plus simple SVG icons and the `class` attribute on every tag.
   *   Content can then use any CSS class from your app, for example to look like your own buttons or
   *   forms, so only use it if you trust everyone who can edit content in Flows.
   * - `"deprecated"`: DOMPurify's default allowlist: keeps `class`, `id`, any inline `style`,
   *   `<style>` tags, SVG, MathML, forms and media, and removes scripts, event handlers, `iframe`,
   *   `object`, `embed`, `meta`, `link`, `base` and `javascript:` URLs. `<style>` tags apply to your
   *   whole page, so content can restyle or cover it, and an `id` or `name` can replace a global
   *   variable of your page that has the same name (DOM clobbering). Use it only while moving
   *   content to another preset, it will be removed in a future major version.
   *
   * The built-in components keep content inside their box with every preset. Only `<style>` tags,
   * popovers and dialogs, allowed by `"deprecated"` or your own rules, can get around that.
   *
   * With every preset and your own rules, links with a `target` get `rel="noopener noreferrer"`, and
   * a `target` that names a frame or window (anything but `_blank`, `_self`, `_parent`, `_top` or
   * empty) opens a new tab instead of the frame or window of your page with that name. Except with
   * `"deprecated"`, links and images lose a URL of more than 2000 characters.
   *
   * You can also pass your own rules: the allowed tags, each with its allowed attributes. Attributes
   * listed under `"*"` are allowed on every tag. `"aria-*"` and `"data-*"` allow every attribute with
   * that prefix. Your rules are applied as written, without the inline style and SVG filtering of the
   * presets. Links still need `http:`, `https:`, `mailto:`, `tel:`, `sms:` or a relative URL. Allowing
   * `script`, `iframe`, `srcdoc`, event handlers like `onclick` or `<style>` lets content from Flows
   * run code in your app or restyle your whole page, and allowing `base`, `meta`, `link`, `form`,
   * `input` or the `form` attribute lets it change where your page's links and forms go or collect
   * what your users type. Allowing `id` or `name` lets content replace global variables of your
   * page that have the same name (DOM clobbering), and allowing `class` lets it use any CSS class of
   * your app.
   *
   * Needs `@flows/js-components` from the same release, older versions ignore this option.
   *
   * @default "default"
   *
   * @example
   * ```ts
   * init({
   *   htmlAllowlist: "strict",
   * });
   *
   * // Your own rules
   * init({
   *   htmlAllowlist: { p: [], strong: [], a: ["href", "target"], "*": ["class"] },
   * });
   * ```
   */
  htmlAllowlist?: HtmlAllowlist;

  /**
   * Domains that links in content from Flows may point to. Links to any other domain are blocked: buttons
   * render without a link, and links in HTML lose their `href` but keep their text. Each blocked URL is
   * logged as a console warning.
   *
   * Because the list lives in your code, nobody who can change content in Flows can send your users to
   * another site, for example a fake login page.
   *
   * - `"customer.com"` matches only `customer.com`.
   * - `"*.customer.com"` matches every subdomain, like `app.customer.com`, but not `customer.com`.
   *   List both to allow both.
   * - Entries are host names only, without a scheme, port or path. Ports are ignored, `customer.com`
   *   also allows `https://customer.com:8443`. Case, a trailing dot and international domain names
   *   are normalized.
   * - Relative URLs (`/settings`, `?tab=billing`, `#section`) and absolute URLs to the host of the
   *   current page are always allowed.
   * - `mailto:` links are allowed when every recipient's domain (including `cc` and `bcc`) is in the
   *   list. `tel:` and `sms:` links have no domain and are always allowed.
   *
   * Covers button and action URLs and survey link and end screen URLs in component props, and links
   * in HTML rendered by the built-in components from `@flows/js-components` of the same release.
   * Your own components must check URLs and HTML they render with `getSafeUrl` and `sanitizeHtml`
   * from `@flows/js/sanitize`. Images are not affected.
   *
   * When not set, links can point to any domain. An empty array allows only relative links.
   *
   * @example
   * ```ts
   * init({
   *   allowedLinkDomains: ["customer.com", "*.customer.com"],
   * });
   * ```
   */
  allowedLinkDomains?: AllowedLinkDomains;
}
