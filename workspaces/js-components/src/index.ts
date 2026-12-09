import "@flows/styles/index.css";

export * from "./render";
export * from "./slot";
export type { Component, Components, TourComponent, TourComponents } from "./types/components";

// Content security, for your own components
export { sanitizeHtml } from "./lib/sanitize-html";
export { getSafeUrl } from "@flows/shared";
export type {
  SanitizeHtmlOptions,
  SafeUrlOptions,
  HtmlAllowlist,
  HtmlAllowlistPreset,
  HtmlAllowlistRules,
  AllowedLinkDomains,
} from "@flows/shared";
