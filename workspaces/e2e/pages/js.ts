import "./report-csp-violations";
import type {
  CustomFetch,
  HtmlAllowlist,
  Action as IAction,
  LanguageOption,
  OnNavigate,
} from "@flows/js";
import {
  getSafeUrl,
  init,
  resetAllWorkflowsProgress,
  resetWorkflowProgress,
  addFloatingBlocksChangeListener,
  addSlotBlocksChangeListener,
  fetchWorkflows,
  getCurrentSlotBlocks,
} from "@flows/js";
import { sanitizeHtml } from "@flows/js/sanitize";
import type { FlowsSlot } from "@flows/js-components";
import { setupJsComponents } from "@flows/js-components";
import * as _components from "@flows/js-components/components";
import * as _tourComponents from "@flows/js-components/tour-components";
import * as _surveyComponents from "@flows/js-components/survey-components";
import "@flows/js-components/index.css";
import type { StateMemory as IStateMemory } from "@flows/js";
import { startWorkflow } from "@flows/js";
import { css, LitElement } from "lit";
import { property } from "lit/decorators.js";
import { ifDefined } from "lit/directives/if-defined.js";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import type { FlowsProperties } from "@flows/js";
import { html, unsafeStatic } from "lit/static-html.js";

const customFetchFn: CustomFetch = (url, options) => {
  return fetch(url, {
    ...options,
    headers: {
      ...(options?.headers as Record<string, string>),
      "x-test-header": "my-custom-value",
    },
  });
};

const apiUrl = new URLSearchParams(window.location.search).get("apiUrl") ?? undefined;
const customFetch =
  new URLSearchParams(window.location.search).get("customFetch") === "true"
    ? customFetchFn
    : undefined;
const noCurrentBlocks =
  new URLSearchParams(window.location.search).get("noCurrentBlocks") === "true";
const language = new URLSearchParams(window.location.search).get("language") as LanguageOption;
const organizationId = new URLSearchParams(window.location.search).get("organizationId");
const slotLimit = new URLSearchParams(window.location.search).get("slotLimit");
const debugParam = new URLSearchParams(window.location.search).get("debug");
const debug = debugParam === null ? undefined : debugParam === "true";
const customDebugShortcut =
  new URLSearchParams(window.location.search).get("customDebugShortcut") === "true";
const enableOnNavigate =
  new URLSearchParams(window.location.search).get("customNavigation") === "true";
const signature = new URLSearchParams(window.location.search).get("signature") ?? undefined;
const htmlAllowlistParam = new URLSearchParams(window.location.search).get("htmlAllowlist");
const htmlAllowlist: HtmlAllowlist | undefined = htmlAllowlistParam?.startsWith("{")
  ? (JSON.parse(htmlAllowlistParam) as HtmlAllowlist)
  : ((htmlAllowlistParam ?? undefined) as HtmlAllowlist | undefined);
const allowedLinkDomainsParam = new URLSearchParams(window.location.search).get(
  "allowedLinkDomains",
);
const allowedLinkDomains = allowedLinkDomainsParam?.split(",").filter(Boolean);

class Card extends LitElement {
  @property({ type: String })
  text: string;

  __flows: FlowsProperties;

  static styles = css`
    .flows-card {
      border: 1px solid black;
      padding: 16px;
      border-radius: 4px;
    }
  `;

  render() {
    return html`<div class="flows-card">
      <p class="card-text">${this.text}</p>
      <p>key: ${this.__flows.key}</p>
    </div>`;
  }
}

class BlockTrigger extends LitElement {
  @property({ type: String })
  title: string;

  @property({ type: Array })
  items: { text: string; trigger?: () => void }[];

  @property({ type: Function })
  trigger: () => void;

  render() {
    return html`<div class="flows-card">
      <p>${this.title}</p>
      <button @click=${this.trigger}>Trigger</button>
      <ul>
        ${this.items.map(
          (item) =>
            html`<li>
              <button @click=${item.trigger}>${item.text}</button>
            </li>`,
        )}
      </ul>
    </div>`;
  }
}

class StateMemory extends LitElement {
  @property({ type: String })
  title: string;

  @property({ type: Object })
  checked: IStateMemory;

  render() {
    return html`<div class="flows-card">
      <p>${this.title}</p>
      <p>checked: ${this.checked.value.toString()}</p>
      <button @click=${() => this.checked.setValue(true)}>true</button>
      <button @click=${() => this.checked.setValue(false)}>false</button>
    </div>`;
  }
}

class Action extends LitElement {
  @property({ type: String })
  title: string;

  @property({ type: Object })
  action: IAction;

  render() {
    const ActionEl = this.action.url ? "a" : "button";
    return html`<div class="flows-card">
      <p>${this.title}</p>
      <${unsafeStatic(ActionEl)}
        href=${this.action.url}
        target=${this.action.openInNew ? "_blank" : undefined}
        @click=${this.action.callAction}
      >
        ${this.action.label}
      </${unsafeStatic(ActionEl)}>
    </div>`;
  }
}

// Custom component that renders HTML and a link from Flows with the exported helpers
class SanitizedHtml extends LitElement {
  @property({ type: String })
  body: string;

  @property({ type: String })
  link?: string;

  render() {
    return html`<div class="sanitized-html">
      <div>${unsafeHTML(sanitizeHtml(this.body))}</div>
      ${
        this.link
          ? html`<a class="custom-link" href=${ifDefined(getSafeUrl(this.link))}>Custom link</a>`
          : null
      }
    </div>`;
  }
}

// Counterpart of the React SpreadProps component, block properties are set on this element
class SpreadProps extends LitElement {
  render() {
    return html`<div class="spread-props"></div>`;
  }
}

const onNavigate: OnNavigate = (href, event) => {
  event.preventDefault();
  const to = href.startsWith("/") ? href : `/${href}`;
  window.history.pushState({}, "", `#${to}`);
};

init({
  environment: "prod",
  organizationId: organizationId ?? "orgId",
  userId: "testUserId",
  signature,
  language,
  apiUrl,
  customFetch,
  userProperties: {
    email: "test@flows.sh",
    age: 10,
  },
  onNavigate: enableOnNavigate ? onNavigate : undefined,
  htmlAllowlist,
  allowedLinkDomains,
  debug,
  onDebugShortcut: customDebugShortcut ? (event) => event.key === "F2" : undefined,
});

const components = {
  ..._components,
  Card,
  BlockTrigger,
  StateMemory,
  Action,
  SanitizedHtml,
  SpreadProps,
};
const tourComponents = {
  ..._tourComponents,
  Card,
  Action,
};
const surveyComponents = {
  ..._surveyComponents,
};

setupJsComponents({ components, tourComponents, surveyComponents });

addFloatingBlocksChangeListener((blocks) => {
  if (!noCurrentBlocks)
    document.querySelector(".current-blocks")!.textContent = JSON.stringify(blocks);
});
addSlotBlocksChangeListener("my-slot", () => {
  if (!noCurrentBlocks)
    document.querySelector(".current-slot-blocks")!.textContent = JSON.stringify(
      getCurrentSlotBlocks("my-slot"),
    );
});

(document.querySelector("#resetAllWorkflowsProgress") as HTMLButtonElement).addEventListener(
  "click",
  () => {
    void resetAllWorkflowsProgress();
  },
);
(document.querySelector("#resetWorkflowProgress") as HTMLButtonElement).addEventListener(
  "click",
  () => {
    void resetWorkflowProgress("my-workflow-id");
  },
);
(document.querySelector("#startWorkflow") as HTMLButtonElement).addEventListener("click", () => {
  void startWorkflow("my-start-block");
});
(document.querySelector("#changeLocation") as HTMLButtonElement).addEventListener("click", () => {
  window.history.pushState({}, "", window.location.pathname + "?v=1");
});
document.querySelector("#fetchWorkflows")?.addEventListener("click", () => {
  void fetchWorkflows().then(({ workflows }) => {
    document.querySelector(".workflows")!.textContent = JSON.stringify(workflows);
  });
});

const flowsSlotElement = document.querySelector<FlowsSlot>("flows-slot");
if (flowsSlotElement) flowsSlotElement.limit = slotLimit ? Number(slotLimit) : undefined;
