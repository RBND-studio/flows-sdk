import type {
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
   * Custom keyboard shortcut handler for opening the debug panel.
   *
   * By default, the debug panel opens with `Cmd + Option + Shift + F` on Mac or `Ctrl + Alt + Shift + F` on Windows/Linux.
   *
   * Use this function to customize the shortcut or disable it entirely.
   *
   * @param event - The `keydown` keyboard event to evaluate
   * @returns `true` to open the debug panel, `false` to ignore the shortcut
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
   * HTML allowed in content from Flows: the body, title and description fields rendered by the
   * built-in components from `@flows/js-components`. Everything else is removed before rendering.
   *
   * Presets:
   * - `"strict"`: text formatting and links: `p`, `br`, `strong`, `b`, `em`, `i`, `u`, `s`, `code`,
   *   `ul`, `ol`, `li` and `a` with `href`, `target` and `rel`.
   * - `"default"`: `"strict"` plus `div` and `img` with `src`, `alt`, `width` and `height`.
   * - `"relaxed"`: `"default"` plus `span`, `h1` to `h6` and the `class` attribute on every tag.
   *   Content can then use any CSS class from your app. For example, Tailwind's `fixed inset-0` can
   *   cover your whole page, so only use it if you trust everyone who can edit content in Flows.
   *
   * You can also pass your own rules: the allowed tags, each with its allowed attributes. Attributes
   * listed under `"*"` are allowed on every tag.
   *
   * Some HTML is never allowed, whatever you set: `script`, `iframe`, `object`, `embed`, `svg`,
   * `math`, form controls, `style` tags and the `style` attribute, `on*` event handlers, and URLs other
   * than `http:`, `https:`, `mailto:` (links only) and relative URLs in `href` and `src`.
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
}
