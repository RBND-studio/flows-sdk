import "./report-csp-violations";
import type {
  ComponentProps,
  StateMemory as IStateMemory,
  Action as IAction,
  LinkComponentType,
  CustomFetch,
  HtmlAllowlist,
  LanguageOption,
  Workflow,
} from "@flows/react";
import {
  Block,
  FlowsProvider,
  FlowsSlot,
  getSafeUrl,
  resetAllWorkflowsProgress,
  resetWorkflowProgress,
  startWorkflow,
  useCurrentFloatingBlocks,
  useCurrentSlotBlocks,
  fetchWorkflows,
} from "@flows/react";
import { sanitizeHtml } from "@flows/react/sanitize";
import type { FC, HTMLAttributes } from "react";
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";

import { HashRouter, Link, Route, Routes } from "react-router";

import * as components from "@flows/react-components";
import * as tourComponents from "@flows/react-components/tour";
import * as surveyComponents from "@flows/react-components/survey";
import "@flows/react-components/index.css";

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
const noUserId = new URLSearchParams(window.location.search).get("noUserId") === "true";
const noCurrentBlocks =
  new URLSearchParams(window.location.search).get("noCurrentBlocks") === "true";
const language = new URLSearchParams(window.location.search).get("language") as LanguageOption;
const organizationId = new URLSearchParams(window.location.search).get("organizationId");
const enableLinkComponent =
  new URLSearchParams(window.location.search).get("customNavigation") === "true";
const slotLimit = new URLSearchParams(window.location.search).get("slotLimit");
const customSlot = new URLSearchParams(window.location.search).get("customSlot") === "true";
const debugParam = new URLSearchParams(window.location.search).get("debug");
const debug = debugParam === null ? undefined : debugParam === "true";
const customDebugShortcut =
  new URLSearchParams(window.location.search).get("customDebugShortcut") === "true";
const signatureValue = new URLSearchParams(window.location.search).get("signature") ?? undefined;
const htmlAllowlistParam = new URLSearchParams(window.location.search).get("htmlAllowlist");
const htmlAllowlist: HtmlAllowlist | undefined = htmlAllowlistParam?.startsWith("{")
  ? (JSON.parse(htmlAllowlistParam) as HtmlAllowlist)
  : ((htmlAllowlistParam ?? undefined) as HtmlAllowlist | undefined);
const allowedLinkDomainsParam = new URLSearchParams(window.location.search).get(
  "allowedLinkDomains",
);
const allowedLinkDomains = allowedLinkDomainsParam?.split(",").filter(Boolean);
const signature = signatureValue === "null" ? null : signatureValue;

const Card: FC<ComponentProps<{ text: string }>> = (props) => (
  <div
    className="flows-card"
    style={{
      border: "1px solid black",
      padding: "16px",
      borderRadius: "4px",
    }}
  >
    <p className="card-text">{props.text}</p>
    <p>key: {props.__flows.key}</p>
  </div>
);

const BlockTrigger: FC<
  ComponentProps<{
    title: string;
    trigger: () => void;
    items: { text: string; trigger?: () => void }[];
  }>
> = (props) => (
  <div className="flows-card">
    <p>{props.title}</p>
    <button onClick={props.trigger}>Trigger</button>
    <ul>
      {props.items.map((item) => (
        <li key={item.text}>
          <button onClick={item.trigger}>{item.text}</button>
        </li>
      ))}
    </ul>
  </div>
);

const StateMemory: FC<
  ComponentProps<{
    title: string;
    checked: IStateMemory;
  }>
> = (props) => (
  <div className="flows-card">
    <p>{props.title}</p>
    <p>checked: {props.checked.value.toString()}</p>
    <button onClick={() => props.checked.setValue(true)}>true</button>
    <button onClick={() => props.checked.setValue(false)}>false</button>
  </div>
);

const Action: FC<ComponentProps<{ title: string; action: IAction }>> = (props) => {
  const ActionEl = props.action.url ? "a" : "button";
  return (
    <div className="flows-card">
      <p>{props.title}</p>
      <ActionEl
        href={props.action.url}
        target={props.action.openInNew ? "_blank" : undefined}
        onClick={props.action.callAction}
      >
        {props.action.label}
      </ActionEl>
    </div>
  );
};

// Custom component that renders HTML and a link from Flows with the exported helpers
const SanitizedHtml: FC<ComponentProps<{ body: string; link?: string }>> = (props) => (
  <div className="sanitized-html">
    <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(props.body) }} />
    {props.link ? (
      <a className="custom-link" href={getSafeUrl(props.link)}>
        Custom link
      </a>
    ) : null}
  </div>
);

// Custom component that passes its properties to an element, like `<div {...props} />`
const SpreadProps: FC<ComponentProps<Record<string, unknown>>> = ({
  __flows: _flows,
  ...props
}) => <div className="spread-props" {...(props as HTMLAttributes<HTMLDivElement>)} />;

const CustomSlot: FC<{ id: string }> = ({ id }) => {
  const blocks = useCurrentSlotBlocks(id);
  return (
    <div className="custom-slot">
      {blocks.map((block) => (
        <Block key={block.id} block={block} />
      ))}
    </div>
  );
};

const Home: FC = () => {
  const floatingBlocks = useCurrentFloatingBlocks();
  const slotBlocks = useCurrentSlotBlocks("my-slot");
  const [workflows, setWorkflows] = useState<Workflow[]>();

  const handleChangeLocation = () => {
    window.history.pushState({}, "", window.location.pathname + "?v=1");
  };

  return (
    <>
      <h1>heading 1</h1>
      <h2 className="age-10">Subtitle</h2>

      {customSlot ? (
        <CustomSlot id="my-slot" />
      ) : (
        <FlowsSlot
          id="my-slot"
          limit={slotLimit ? Number(slotLimit) : undefined}
          placeholder={<p>Slot placeholder</p>}
        />
      )}

      {!noCurrentBlocks && <p className="current-blocks">{JSON.stringify(floatingBlocks)}</p>}
      {!noCurrentBlocks && <p className="current-slot-blocks">{JSON.stringify(slotBlocks)}</p>}

      <button onClick={() => resetAllWorkflowsProgress()}>resetAllWorkflowsProgress</button>
      <button onClick={() => resetWorkflowProgress("my-workflow-id")}>resetWorkflowProgress</button>
      <button onClick={() => startWorkflow("my-start-block")}>startWorkflow</button>
      <button onClick={handleChangeLocation}>changeLocation</button>
      <button
        onClick={() => {
          void fetchWorkflows().then((res) => {
            setWorkflows(res.workflows);
          });
        }}
      >
        fetchWorkflows
      </button>
      <p className="workflows">{JSON.stringify(workflows)}</p>
    </>
  );
};

const AnotherPage: FC = () => {
  return (
    <>
      <h1>Another Page</h1>
    </>
  );
};

const LinkComponent: LinkComponentType = ({ href, children, className, onClick }) => (
  <Link to={href} className={className} onClick={onClick}>
    {children}
  </Link>
);

const App: FC = () => {
  const [count, setCount] = useState(0);
  const [userIdCount, setUserIdCount] = useState(0);
  const [languageState, setLanguage] = useState<LanguageOption | undefined>(language);

  return (
    <HashRouter>
      <FlowsProvider
        organizationId={organizationId ?? "orgId"}
        environment="prod"
        userId={noUserId ? null : `testUserId${userIdCount ? `-${userIdCount}` : ""}`}
        signature={signature}
        language={languageState}
        userProperties={{
          email: "test@flows.sh",
          age: 10,
          count,
        }}
        apiUrl={apiUrl}
        customFetch={customFetch}
        components={{
          ...components,
          Card,
          BlockTrigger,
          StateMemory,
          Action,
          SanitizedHtml,
          SpreadProps,
        }}
        tourComponents={{ ...tourComponents, Card, Action }}
        surveyComponents={{ ...surveyComponents }}
        LinkComponent={enableLinkComponent ? LinkComponent : undefined}
        htmlAllowlist={htmlAllowlist}
        allowedLinkDomains={allowedLinkDomains}
        debug={debug}
        onDebugShortcut={customDebugShortcut ? (event) => event.key === "F2" : undefined}
      >
        <Routes>
          <Route index element={<Home />} />
          <Route path="/another-page" element={<AnotherPage />} />
        </Routes>
        <button onClick={() => setCount((p) => p + 1)}>Increment</button>
        <button onClick={() => setUserIdCount((p) => p + 1)}>Increment user id</button>
        <button onClick={() => setLanguage((prev) => (prev === "en" ? "fr" : "en"))}>
          Change language
        </button>
      </FlowsProvider>
    </HashRouter>
  );
};

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
