import { type HtmlAllowlist, type OnNavigate } from "@flows/shared";

declare global {
  interface Window {
    __flows_onNavigate?: OnNavigate;
    __flows_htmlAllowlist?: HtmlAllowlist;
  }
}
