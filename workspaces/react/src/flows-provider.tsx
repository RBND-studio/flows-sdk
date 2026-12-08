import {
  logBranding,
  sendEvents,
  type CustomFetch,
  type HtmlAllowlist,
  type LanguageOption,
  type LinkComponentType,
  type UserProperties,
} from "@flows/shared";
import { useCallback, useEffect, type FC, type ReactNode } from "react";
import { Debug } from "./components/debug";
import { FloatingBlocks } from "./components/floating-blocks";
import { PathnameProvider } from "./contexts/pathname-context";
import { FlowsContext } from "./flows-context";
import { useBlocks } from "./hooks/use-blocks";
import { useRunningTours } from "./hooks/use-running-tours";
import { globalConfig } from "./lib/store";
import { TourController } from "./tour-controller";
import { type SurveyComponents, type Components, type TourComponents } from "./types";
import { useRunningSurveys } from "./hooks/use-running-surveys";
import { useUserProperties } from "./hooks/use-user-properties";

export interface FlowsProviderProps {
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
   *
   * If set to `null`, the SDK will be disabled while waiting for the `userId`. This is useful when loading the ID asynchronously.
   */
  userId: string | null;
  /**
   * HMAC signature of `userId`, used to verify the user's identity. Learn more about [identity verification](https://flows.sh/docs/sdk/identity-verification).
   *
   * If set to `null`, the SDK will be disabled. This is useful when loading the signature asynchronously.
   *
   * Compute it on your backend as a hex encoded HMAC-SHA256 of `userId`, keyed with a secret from Settings > Environments. Never expose the secret to the browser.
   *
   * Required once identity verification is enforced for the environment. While it is not enforced, an incorrect signature is reported as a console warning and requests still succeed.
   *
   * @example
   * ```tsx
   * // On your frontend
   * const [signature, setSignature] = useState<string>();
   *
   * useEffect(() => {
   *  fetch("/user").then((user) => setSignature(user.signature))
   * }, []);
   *
   * <FlowsProvider
   *   // Pass null as a fallback to disable the SDK while waiting for the signature to load
   *   signature={signature ?? null}
   * />
   *
   * // On your backend
   * const signature = crypto.createHmac("sha256", FLOWS_SECRET).update(userId).digest("hex");
   * ```
   */
  signature?: string | null;
  /**
   * Object with custom [user properties](https://flows.sh/docs/users/properties). Values can be string, number, boolean, or date.
   *
   * When any of the property changes, the SDK will automatically refetch blocks to reflect the updated user properties.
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
   * Components used for workflow blocks.
   */
  components: Components;
  /**
   * Components used for tour blocks.
   */
  tourComponents: TourComponents;
  /**
   * Components used for survey blocks.
   */
  surveyComponents: SurveyComponents;
  /**
   * Language used to enable [localization](https://flows.sh/docs/localization). Based on the set language, the correct translation for the block data will be selected.
   * - `disabled` (default) - The user will be served content in the default language group of your organization.
   * - `automatic` - Automatically detect the user's language and use the matching language group. The language is determined by the `Navigator.language` property in the browser.
   * - Manual - A specific language string, e.g. `en-US`, `fr-FR`, etc. This will use the matching language group for the specified language. See [https://www.localeplanet.com/icu/](https://www.localeplanet.com/icu/) for a full list of supported languages.
   *
   * When the language changes, the SDK will automatically refetch blocks to reflect the updated language.
   * @default "disabled"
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
   * onDebugShortcut={() => false}
   *
   * // Use custom shortcut
   * onDebugShortcut={(e) => {
   *   return e.ctrlKey && e.key === "c"
   * }}
   * ```
   */
  onDebugShortcut?: (event: KeyboardEvent) => boolean;

  /**
   * Custom Link component used for client-side navigation when using components from `@flows/react-components`. Otherwise each link click will result in a full page reload.
   *
   * Expects link component from your router, for example Link from "next/link". The LinkComponent should accept `href`, `className`, `onClick` and `children` props and render html `<a>` element.
   *
   * The LinkComponent will be used for all URLs without domain and without "openInNew" (target="_blank").
   * - `/about` - internal link, use LinkComponent
   * - `?search=test` - internal link, use LinkComponent
   * - `https://example.com` - external link, use standard `<a>` element
   * - `/about` with `openInNew` - external link, use standard `<a>` element with `target="_blank"`
   *
   * @example
   * ```tsx
   * import { Link } from "react-router";
   * import { LinkComponentType } from "@flows/react";
   *
   * // Adapt "react-router" Link to Flows LinkComponentType
   * const LinkComponent: LinkComponentType = ({ href, children, className, onClick }) => (
   *   <Link to={href} className={className} onClick={onClick}>
   *     {children}
   *   </Link>
   * )
   *
   * // Pass the LinkComponent to FlowsProvider
   * <FlowsProvider
   *   LinkComponent={LinkComponent}
   * />
   * ```
   */
  LinkComponent?: LinkComponentType;

  /**
   * HTML allowed in content from Flows: the body, title and description fields rendered by the
   * built-in components from `@flows/react-components`. Everything else is removed before rendering.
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
   * ```tsx
   * <FlowsProvider htmlAllowlist="strict" />
   *
   * // Your own rules
   * <FlowsProvider
   *   htmlAllowlist={{ p: [], strong: [], a: ["href", "target"], "*": ["class"] }}
   * />
   * ```
   */
  htmlAllowlist?: HtmlAllowlist;

  children: ReactNode;
}

export const FlowsProvider: FC<FlowsProviderProps> = (props) => {
  return (
    <PathnameProvider>
      <FlowsProviderInner {...props} />
    </PathnameProvider>
  );
};

const FlowsProviderInner: FC<FlowsProviderProps> = ({
  children,
  apiUrl = "https://api.flows-cloud.com",
  customFetch,
  environment,
  organizationId,
  userId,
  signature,
  components,
  tourComponents,
  surveyComponents,
  userProperties: _userProperties = {},
  language,
  debug,
  onDebugShortcut,
  LinkComponent,
  htmlAllowlist,
}) => {
  // oxlint-disable-next-line react/immutability
  globalConfig.apiUrl = apiUrl;
  // oxlint-disable-next-line react/immutability
  globalConfig.environment = environment;
  // oxlint-disable-next-line react/immutability
  globalConfig.organizationId = organizationId;
  // oxlint-disable-next-line react/immutability
  globalConfig.userId = userId;
  // oxlint-disable-next-line react/immutability
  globalConfig.signature = signature;
  // oxlint-disable-next-line react/immutability
  globalConfig.customFetch = customFetch;

  const userProperties = useUserProperties(_userProperties);

  const onAfterLoad = useCallback(() => {
    void sendEvents(globalConfig.customFetch);
  }, []);
  const { blocks, freeOrg, tourConcurrency, error, wsError, removeBlock, updateBlock } = useBlocks({
    apiUrl,
    environment,
    organizationId,
    userId,
    signature,
    userProperties,
    language,
    onAfterLoad,
  });

  const runningTours = useRunningTours({ blocks, tourConcurrency, removeBlock, userProperties });
  const runningSurveyBlockStateIds = useRunningSurveys({ blocks, userProperties });

  useEffect(() => {
    window.__flows_LinkComponent = LinkComponent;
  }, [LinkComponent]);
  useEffect(() => {
    window.__flows_htmlAllowlist = htmlAllowlist;
  }, [htmlAllowlist]);

  // Log a "Powered by Flows" message in the console for free orgs
  useEffect(() => {
    if (!freeOrg) return;
    logBranding();
  }, [freeOrg]);

  return (
    <FlowsContext.Provider
      value={{
        userProperties,
        blocks,
        freeOrg,
        components,
        runningTours,
        runningSurveyBlockStateIds,
        tourComponents,
        surveyComponents,
        removeBlock,
        updateBlock,
      }}
    >
      {children}
      <FloatingBlocks />
      <TourController />

      <Debug
        enabled={debug}
        blocksError={error}
        wsError={wsError}
        environment={environment}
        organizationId={organizationId}
        userId={userId}
        signature={signature}
        userProperties={userProperties}
        onDebugKeydown={onDebugShortcut}
        language={language}
      />
    </FlowsContext.Provider>
  );
};
