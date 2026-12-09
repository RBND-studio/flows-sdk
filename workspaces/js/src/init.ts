import { getPathname, sendEvents } from "@flows/shared";
import { handleDocumentClick } from "./lib/click";
import { connectToWebsocketAndFetchBlocks } from "./lib/blocks";
import { addHandlers } from "./lib/handler";
import { config, pathname } from "./store";
import { type FlowsOptions } from "./types/configuration";
import { createKeydownDebugListener, initDebugPanel } from "./lib/debug";

let locationChangeInterval: number | null = null;

/**
 * Identify the user and initialize `@flows/js`.
 *
 * @param options - The configuration options for Flows
 */
export const init = ({ debug, onDebugShortcut, ...options }: FlowsOptions): void => {
  const apiUrl = options.apiUrl ?? "https://api.flows-cloud.com";
  config.value = { ...options, apiUrl };

  window.__flows_onNavigate = options.onNavigate;
  window.__flows_htmlAllowlist = options.htmlAllowlist;
  window.__flows_allowedLinkDomains = options.allowedLinkDomains;

  connectToWebsocketAndFetchBlocks({
    onAfterLoad: () => {
      void sendEvents(options.customFetch);
    },
  });

  if (locationChangeInterval !== null) clearInterval(locationChangeInterval);
  locationChangeInterval = window.setInterval(() => {
    const newPathname = getPathname();
    if (pathname.value !== newPathname) {
      pathname.value = newPathname;
    }
  }, 250);

  addHandlers([
    { type: "click", handler: handleDocumentClick },
    { type: "keydown", handler: createKeydownDebugListener(onDebugShortcut) },
  ]);

  initDebugPanel(debug);
};
