import { type AllowedLinkDomains, type HtmlAllowlist, type OnNavigate } from "@flows/shared";

declare global {
  interface Window {
    __flows_onNavigate?: OnNavigate;
    __flows_htmlAllowlist?: HtmlAllowlist;
    __flows_allowedLinkDomains?: AllowedLinkDomains;
  }
}
