import { type HtmlAllowlist, type LinkComponentType } from "@flows/shared";

declare global {
  interface Window {
    __flows_LinkComponent?: LinkComponentType;
    __flows_htmlAllowlist?: HtmlAllowlist;
  }
}
