# AGENTS.md

Instructions for coding agents working in the Flows SDK repository. Claude Code loads this file through `CLAUDE.md`; other tools read it directly.

**This repository is public.** Everything you write here (code, comments, tests, commit messages, PR descriptions) is visible to anyone. Never add secrets, tokens, internal host names, customer data, or details about private Flows infrastructure. Examples use the placeholders `YOUR_ORGANIZATION_ID` and `YOUR_USER_ID`.

## What this is

Flows (flows.sh) is a product adoption platform. Customers build workflows (tours, surveys, checklists, modals, banners) in the Flows dashboard; the SDKs in this repo run inside the customer's app, fetch the blocks the current user should see from the Flows API (`https://api.flows-cloud.com`, not in this repo), and render them with the customer's own components or with the built in ones.

| Package | Directory | Published | What it is |
| --- | --- | --- | --- |
| `@flows/js` | `workspaces/js` | yes | Framework agnostic SDK: `init()` plus methods. State in `@preact/signals-core`, debug panel in Lit. |
| `@flows/js-components` | `workspaces/js-components` | yes | Built in UI as Lit custom elements, `setupJsComponents`, `<flows-floating-blocks>`, `<flows-slot>`. Peer of `@flows/js`. |
| `@flows/react` | `workspaces/react` | yes | React SDK: `FlowsProvider`, `FlowsSlot`, `Block`, hooks and methods. |
| `@flows/react-components` | `workspaces/react-components` | yes | Built in UI as React components. Peer of `@flows/react`. |
| `@flows/shared` | `workspaces/shared` | no | Shared logic and types: API client, websocket, matchers, component props, tour logic, `log`. Consumed as TypeScript source. |
| `@flows/styles` | `workspaces/styles` | no | Plain CSS for the built in components and the debug panel. |
| `e2e` | `workspaces/e2e` | no | Playwright tests and the Vite test app they run against. |

How the pieces fit:

- `@flows/shared` and `@flows/styles` are dev dependencies that tsdown **bundles into each published package**. A fix in `shared` reaches customers only when every affected package is released (a websocket fix ships as both `@flows/js` and `@flows/react`).
- `js-components` imports `@flows/js` and `react-components` imports `@flows/react` (for `getSafeUrl`, and `sanitizeHtml` from the SDK's `/sanitize` entry). Both component packages declare their SDK as a peer (`>=2.0.0`), so they must keep working with every SDK version in that range: anything new they import from the SDK means raising the peer range. Navigation and link handling go through `window` globals (`window.__flows_onNavigate` set by `@flows/js`, `window.__flows_LinkComponent` set by `FlowsProvider`), and so do the content options: `init()` and `FlowsProvider` set `window.__flows_htmlAllowlist` and `window.__flows_allowedLinkDomains`, and the component packages set `window.__flows_componentsSanitizeHtml` (in their `src/lib/sanitize-html.ts`) so the SDK can warn when an older component package ignores those options. Keep those contracts stable.
- API calls live in `workspaces/shared/src/api.ts`: `POST /v2/sdk/blocks`, `/v2/sdk/workflows`, `/v2/sdk/events`, `/v2/sdk/survey`, each with an `x-flows-version` header. Events go through a retrying queue (`event-queue.ts`). Live updates come over `${apiUrl}/ws/sdk/block-updates` with jittered reconnect (`websocket-reconnect/`).
- `examples/` holds starter apps for each framework. They are **not** part of the pnpm workspace, have no lock files, depend on **published** npm versions, and are not linted, type checked or tested by CI.

## Setup

- Node `^26` (`.nvmrc`; `engineStrict` is on, so pnpm refuses other versions). Node 26 no longer bundles Corepack, so get pnpm with `npm install -g corepack && corepack enable pnpm` (the version comes from `packageManager`). Check that `pnpm -v` prints that version: an older global pnpm earlier in `PATH` rewrites `pnpm-lock.yaml` on `pnpm install` and resolves other dependency versions.
- `pnpm install` from the root. It also builds every published package (each package's `prepare` script runs its build).
- **Build before `tsc` or e2e.** `js-components` and the e2e app resolve the other `@flows/*` packages through their built `dist/` folders, so after changing source or public types run `pnpm build`, or keep `pnpm -r --parallel dev` running (tsdown watch for all four published packages, each also watching `shared` and `styles`).
- First e2e run: `pnpm e2e playwright:install` downloads chromium, firefox and webkit plus their OS dependencies (`pnpm e2e playwright:install firefox` installs one). Run it again whenever `@playwright/test` changes version: with older browsers every test fails on a missing executable.

## Commands

Run from the repo root. Package shortcuts: `pnpm js|js-components|react|react-components|shared|e2e <script>`.

| Task | Command |
| --- | --- |
| Build all packages | `pnpm build` |
| Watch all packages | `pnpm -r --parallel dev` (one package: `pnpm js dev`; each watcher only rebuilds its own package plus `shared` and `styles`) |
| Lint (oxlint, type aware) | `pnpm lint` |
| Type check | `pnpm tsc` (build first) |
| Unit tests | `pnpm test`; one file: `pnpm shared test src/blocks/blocks.spec.ts`; by name: `pnpm shared test -t "getReconnectDelay"` |
| E2E, everything | `pnpm e2e playwright` (needs port 3000 free; builds and previews the test app itself) |
| E2E, one spec, one browser | `pnpm e2e playwright tests/slot.spec.ts --project=chromium` |
| E2E, one SDK | add `-g "react"` or `-g "js"` (titles start with the package name; a few use other formats, so check the list with `--list`) |
| See a change in a browser | `pnpm e2e playwright tests/<spec>.spec.ts --ui` (or `--headed --project=chromium`): runs the spec with its mocked blocks so you can watch both SDKs render |
| Refresh the API schema that mocks are checked against | `pnpm e2e update-api-schema` (needs network; see [Testing](#testing)) |
| Take new component screenshots from the CI run of the current commit | `pnpm e2e update-screenshots` (needs `gh`; see [Testing](#testing)) |
| Spelling | `pnpm spellcheck` |
| Format | `pnpm exec oxfmt <files>` |
| Everything the pre-push hook runs | `pnpm pre-push` (lint, test, tsc, spellcheck) |

## Rules for changing the SDK

### Keep the two SDKs in step

- Behavior lives in `@flows/shared` whenever it can. What can't (store wiring, rendering) must change in **both** `js` and `react`, and component changes in **both** `js-components` and `react-components`.
- The component libraries mirror each other: same folders (`components/`, `tour-components/`, `survey-components/`, `internal-components/`), same file names, same export names. Keep it that way.
- E2E specs run every test against both SDKs (see [Testing](#testing)). A change that only works in one SDK is not done.
- `e2e/tests/components/sdk-parity.spec.ts` compares the built-in components of both SDKs and fails when one of them looks or acts differently. It can't see a mistake made in both, or in the shared CSS.
- Keyboard and focus behavior is shared in `shared/src/components/keyboard.ts`. A modal with an overlay takes the focus and gives it back. All modal steps of a tour share one element or component, so an effect that has to run for every step needs the step in its dependencies.
- A live update moves the block to the end of the list. That disconnects and connects its Lit element, while a React component notices nothing. So `connectedCallback` has to continue where `disconnectedCallback` stopped: `e2e/tests/components/moved-block.spec.ts` covers this.
- Every overlay gets its ref from `createOverlayRef` in `shared/src/components/overlay.ts`. It keeps the page dark when one step of a tour replaces another, and hides presses on the overlay from the page, so they don't close a menu there. An overlay blocks clicks on the page for as long as it shows and never closes anything. `positionOverlay` keeps the target of a tooltip clickable, and `overlay-scroll.ts` scrolls elements of the page below the overlay, the browser only scrolls the page itself.
- A modal or tooltip that the user can't leave doesn't block the page (`data-blocking="false"`). `canLeave` in `shared/src/components/can-leave.ts` is the only definition of that: a close button, a button that exits the block or step (`isExit`, so not a link or a block trigger), or for a tooltip a tour step that waits for something. A modal covers what its step waits for, so a wait doesn't count there. While such a component is on top, no overlay below it blocks either, and Escape goes to the component below.
- A tooltip stays as it is while the user presses on it (`createPressHold` in `shared/src/components/press-hold.ts`). Menus close when a press outside of them starts, which would take away a tooltip that points at the menu before its button gets the click.
- Modals, tooltips and cards close with Escape through `closeOnEscape` in `shared/src/components/keyboard.ts`. It does the same as the close button, and only the top component reacts, after all listeners of the page. Surveys, hints and the checklist leave the key alone, Escape would lose the answers of a survey, and an open hint keeps it from the components below.
- Tour steps that wait for a click match it in the capture phase, before the page can remove the element, and continue after the event (`shared/src/click-wait.ts`). A button of the step that was clicked wins over the wait, so everything that ends a step calls `cancelClickWait`.

### Public API is a contract

- Customers depend on: exported functions, components and types; component export names (`BasicsV2Modal`, `BasicsV2Tooltip`, ...), which match the `componentType` strings the API sends; custom element tag names (`flows-*`); CSS class names (`flows_basicsV2_<component>_<element>`) and CSS variables (`--flows-basicsV2-*`), which are the theming surface. Never rename or remove any of these in a minor or patch change.
- Public types are re-exported by an explicit list in `workspaces/js/src/index.ts` **and** `workspaces/react/src/index.ts`. A new public type goes in both.
- Every public export gets TSDoc: what it does, an `@example`, and a link to the relevant page on `https://flows.sh/docs`. Escape `>` in TSDoc as `\>`.
- Deprecate before removing: mark with `@deprecated` and say what to use instead. `typescript/no-deprecated` is an error, so intentional internal uses need `// oxlint-disable-next-line typescript/no-deprecated - <reason>`.
- The SDK must tolerate API responses from newer and older backends: ignore unknown fields, keep handling legacy ones until the API stops sending them (see the TODO in `shared/src/component-props/component-props.ts`), and log rather than throw on formats it doesn't understand.
- Type every field that `e2e/tests/api-schema.json` lists as nullable as `field?: T | null`: the API sends `null` for a field without a value, or leaves it out. Handle both the same way with `??`, `typeof` or a truthiness check, never with `=== undefined`, a default parameter or `in`. `e2e/tests/null-fields.spec.ts` renders blocks with every nullable field set to `null`; add new ones to it.

### Runs in someone else's app

- **SSR safe.** Never touch `window`, `document` or `localStorage` at module load or during a server render. Guard with `typeof window === "undefined"`, or do it in an effect. The React bundles carry a `"use client"` banner, which has to stay the first statement of every file.
- **Strict CSP.** Many customers ship a strict Content Security Policy. Don't add inline scripts, `eval`, `new Function`, or new inline `<style>` elements or `style` attributes. Set dynamic styles through `element.style.x` (in Lit with a `ref`, as in `internal-components/base-card.ts`) and put static CSS in `@flows/styles`. Not Lit `styleMap`, `unsafeCSS` or a `style="${...}"` binding: the first two are lint errors, and `styleMap` and the binding write the `style` attribute as text, which a strict CSP blocks and where a `;` in a value from the API adds declarations. Static CSS that has to be injected at runtime goes through `adoptStyleSheet` from `@flows/shared`, as the debug panels do. It adds a constructed stylesheet, which CSP doesn't check, so never pass it anything from the API. Every e2e test runs under `style-src 'self'` and fails on a CSP violation (see [Testing](#testing)), so a new `style` attribute or `<style>` element shows up there. Writes through `element.style` pass that check, so never put API data in `style.cssText`, where a `;` adds declarations: assign single properties. `e2e/tests/csp.spec.ts` renders every built-in component; add new components to it.
- **Untrusted HTML.** Rich text and links from the API are untrusted. Before anything reaches an HTML sink (`innerHTML`, React `dangerouslySetInnerHTML`, Lit `unsafeHTML`, which `js-components` uses in the card, hint, modal, tooltip, survey popover and checklist components), pass it through `sanitizeHtml`: the SDKs export it from a separate `/sanitize` entry (`js/src/sanitize.ts`, `react/src/sanitize.ts`) so apps that don't use it don't ship DOMPurify, and the component packages import it through their own `src/lib/sanitize-html.ts`. Keep it out of the main entries: DOMPurify runs code at import, so bundlers can't drop it once it's imported. It applies the customer's `htmlAllowlist` and `allowedLinkDomains` (logic in `shared/src/sanitize-html.ts`), and the element it renders into must keep content inside its box: render it with the `Text` component, or add the element's class to the `contain: paint` rules in `styles/src/text.css` (see the checklist item title). URLs from API data that end up in an `href` or `src` go through `getSafeUrl` (from `@flows/shared` in the SDKs, from the SDK in the component packages): it allows only `http:`, `https:`, `mailto:`, `tel:`, `sms:` and relative URLs (no `javascript:` or `data:`) and applies `allowedLinkDomains`. `isInternalLink` in `shared/src/pathname.ts` decides routing, it is not a safety check. Never add a sink or link without these checks, and add each new place that renders HTML to `HTML_COMPONENTS` in `e2e/tests/content-safety.spec.ts`, which runs script payloads in all of them (a test there fails until you do), and each new button or link to `getLinkBlocks` in the same file. In `js-components`, block data reaches components as element properties through `spreadProps` (`src/spread-props.ts`), which leaves out `innerHTML`, `outerHTML`, `style`, `className`, `classList` and `id` unless the component defines them, and always leaves out Lit's own fields like `renderRoot` and keys starting with `__` or `_$` (except `__flows`) (`isAssignableElementProperty` in `shared/src/element-props.ts`): never assign block data to an element another way. In React, block props go through `omitReactReservedProps` (`react/src/lib/active-block.ts`), which drops `key`, `ref` and `dangerouslySetInnerHTML`. Callback props such as `complete` and `cancel` come from block data when the block has no matching exit node, so they can be strings: call them only after a `typeof value === "function"` check, and never hand one to `setTimeout` directly, which runs a string as code. Block data can also replace an arrow function in a field of a Lit component, but not a method, so write a method and call it from an inline function. Links that open a new tab get `rel={NEW_TAB_LINK_REL}`.
- **Other data from the API is untrusted too, and must never throw.** An exception during React render or in an effect unmounts the customer's whole app, and in `@flows/js` it stops every block from rendering. CSS selectors (`targetElement`, triggers, waits) go through `isValidSelector` or `querySelectorSafe` from `shared/src/matchers`, regular expressions through `$regex` (it refuses long patterns and ones that could backtrack long enough to freeze the page, estimated by `getRegexCost` in `shared/src/primitive-matchers/regex-cost.ts`, and limits the time that all patterns take together), and component types are looked up with `getBlockComponent` (it skips `Object.prototype` members like `constructor` or `__proto__` unless the map defines them itself). A value from the API that ends up in a class name must be one of the known values (see `getModalPosition`), never interpolated as is: a space would add classes of the host page. `e2e/tests/untrusted-block-data.spec.ts` covers these cases.
- **Storage can be blocked.** When the browser blocks site data, even reading `window.sessionStorage` throws, and a write throws when the storage is full. Use `getStorageItem`, `setStorageItem` and `removeStorageItem` from `shared/src/storage.ts` for `localStorage` and `sessionStorage`, and make sure the feature works when nothing is stored. `e2e/tests/blocked-storage.spec.ts` runs a tour, a checklist, a survey and the debug panel without storage.
- **Small bundles.** Every runtime dependency ships to the customer's users. Don't add one without a clear reason, prefer `es-toolkit` and what is already there, keep `sideEffects: false`, and lazy load anything heavy (the debug panel is the pattern).
- **Quiet.** Log through `log` from `@flows/shared` (it adds the Flows badge). No stray `console.*`.
- **React 17 and up.** Both React packages declare `react >=17.0.2`: don't use React 18+ only APIs (`useId`, `useSyncExternalStore`, `useTransition`, ...) without a fallback.
- Browser targets: tsconfig targets ES2017 with `lib` es2022 + dom. There is no browserslist; when in doubt, check that an API works in the current Safari, Firefox and Chrome and avoid anything very new.

## Testing

Every behavior change needs a test. Unit tests where the logic is pure, e2e for anything a user could see or the API could observe.

- **Unit tests (Vitest)** exist only in `@flows/shared`, colocated as `src/<module>/<module>.spec.ts`, using `describe`/`it`/`expect`/`vi` from `vitest` and jsdom. The other packages have no Vitest config; adding unit tests there means adding one (with jsdom), so prefer moving logic into `shared`.
- An unclosed CSS selector like `[invalid` or `a[href` is valid (the end of the input closes it), so it doesn't test the invalid selector path. Use `<invalid>` or an unknown pseudo-class.
- jsdom is not a browser: its CSS parser splits some properties differently (`text-align` becomes `text-align-all` and `text-align-last`) and `window` has no named access by element `id`. Check CSS and DOM behavior in an e2e spec too.
- **E2E (Playwright)** in `workspaces/e2e/tests` (component specs in `tests/components/`). The pattern every spec follows:
  - Tests are defined inside `const run = (packageName: string) => { ... }` and executed with `run("js"); run("react");`. Test names look like `${packageName} - should render ...`; tests visit `/${packageName}.html`.
  - Import `test` and `expect` from `tests/fixtures.ts`, not `@playwright/test` (lint enforced). Its fixture fails the test on any CSP violation: `vite preview` serves the test app with a CSP that blocks inline styles (`vite.config.mts`) and the pages log each violation (`pages/report-csp-violations.ts`). The dev server (`pnpm e2e vite`) has no CSP, because Vite injects CSS there with `<style>` elements. Only tests that render the customer's inline styles in rich text on purpose turn it off, with `test.use({ bypassCSP: true })` in a `test.describe`.
  - A `test.beforeEach` mocks the websocket: `page.routeWebSocket((url) => url.pathname === "/ws/sdk/block-updates", () => {})`. Without it, specs get flaky.
  - Mock blocks with `mockBlocksEndpoint(page, blocks, options)` and build blocks with `getBlock`, `getSurvey`, `getTour`, `getTourStep` and `getWaitStep` from `tests/utils.ts`: their defaults match the API and you pass the fields that differ (`undefined` removes a default). When several tests in a spec need the same block, wrap the builder in that spec instead of writing out the whole block, so a new field in the API means one edit. `tests/fixtures.ts` answers `/v2/sdk/events`, `/v2/sdk/survey` and `/v2/sdk/workflows` with an empty success in every test; add a `page.route` only when a test needs another answer. Assert outgoing calls with `page.waitForRequest(...)` on the `/v2/sdk/*` URL and request body. Call it before the `page.goto` or click that triggers the request, or the request can be missed. Rendering a block sends a `block-activated` event at an unpredictable moment, so match events by body, never count every `/v2/sdk/events` request. To prove an action sends no event, trigger a later event and wait for it: the event queue sends events one at a time, in order. `toBeHidden()` right after `page.goto` passes before the SDK has loaded its blocks, so open the page with `gotoAndWaitForBlocks(page, url)` from `tests/utils.ts` before asserting that something stays hidden or clicking a tour trigger. The SDK decides which tours to start after that response, so to assert that a tour does not start, also mock `getSlotTour` with `tour_concurrency: true` and wait for its card first.
  - **Mocks have to match the API.** Every test compares each mocked `/v2/sdk/*` success response, and each request the SDK sends there, with `tests/api-schema.json` and fails with the endpoint, the path in the JSON and what was expected (`tests/api-contract.ts`, wired in `tests/fixtures.ts`). Mock with `page.route` or `context.route`: a success response that comes from a server fails the test, because its data could change. Not covered: error responses, websocket messages, whatever the schema leaves open (`data` and `propertyMeta[].value`), and UUID formats, because the test app uses ids like `orgId`.
  - When a mock doesn't match, fix the mock. Call the `allowApiMismatch(reason, paths)` fixture only when the wrong data is what the test is about (malformed blocks, formats from an older or newer API) or when production doesn't send a new field yet. It accepts only the paths you list, copied from the failure message, and fails once they match, so it can't go stale.
  - `tests/api-schema.json` is a snapshot of the `/v2/sdk/*` part of the public API document (`https://api.flows-cloud.com/docs-json`). Never edit it by hand: run `pnpm e2e update-api-schema` after an API release and commit the result. Its diff shows what changed in the API. A test that fails afterwards has an outdated mock, or the SDK and the API really disagree, which is a bug to report and not to opt out of.
  - **Built-in components are compared between the SDKs.** `tests/component-states.ts` lists every component in the states that matter, each with the steps a user can take from there. `tests/components/sdk-parity.spec.ts` opens a state in both SDKs at once and compares elements, classes, attributes, texts, positions, focus, scroll position, accessibility tree, sent events and the picture, after the start and after every step. It has no stored baselines, so it runs in every browser and on every system. Add a state or step when you add a component, a property or a behavior: a test fails while a component has no state. A step waits for its result with `expect`, never for a time. When only the pictures differ, `test-results` and the HTML report have both of them and a diff.
  - Fix a difference between the SDKs instead of accepting it. When a person decides to keep one for now, add it to `KNOWN_DIFFERENCES` in `tests/known-sdk-differences.ts` with the reason and an `align` function that removes only this difference from the pages, so everything else is still compared. Each entry has a test that fails once the SDKs match: delete the entry then.
  - **Screenshots.** `tests/components/screenshots.spec.ts` compares pictures of the built-in components in `tests/screenshots/` with the React SDK, for example to catch a mistake in the shared CSS. It runs only in Chromium on Linux, so in CI: text looks different on macOS. A person approves how a component looks before a picture of it is committed. When a change of the look is intended, push it, wait until all CI jobs have finished (`playwright (chromium)` fails) and run `pnpm e2e update-screenshots`: it takes the new pictures from that run (needs `gh`). Commit them in the same PR, where the reviewer sees the old and the new picture next to each other. Never create them on your machine.
  - `tests/components/readability.spec.ts` checks that long content isn't cut off and that texts and icons have enough contrast in light and dark mode. Buttons and form fields don't inherit `color` or `font-family`, so set both in `@flows/styles` for every new one.
  - The test app in `workspaces/e2e/pages/` takes query parameters (`apiUrl`, `customFetch`, `language`, `organizationId`, `slotLimit`, `customNavigation`, `signature`, `debug`, `customDebugShortcut`, `noUserId` and `customSlot` (React page only), ...). Add a parameter there rather than a new page when a test needs different init options, and wire it in both `js.ts` and `react.tsx`.
  - An overlay covers the page of the test app too. Set `hideOverlay: true` on a modal or tooltip when a test clicks something behind it.
  - `tests/websocket.spec.ts` has one test that talks to the real API and needs network access.
- CI (`.github/workflows/code-checks.yml`) runs e2e in one job per browser, with 4 workers and one retry. A test that passes only on retry is reported as flaky in the PR annotations, not hidden. Each job uploads its HTML report and the traces of failed attempts as the `playwright-<browser>` artifact. The only required check on `main` is the `checks` job, which fails unless every other job succeeded (a skipped job fails it too): add every new job to its `needs`, and keep its name. Locally, run your specs on chromium at least, and on all three for anything layout or event related.

## Definition of done

Before you report a change as finished:

1. `pnpm build` succeeds.
2. `pnpm lint`, `pnpm tsc` and `pnpm test` pass.
3. The e2e specs for every feature you touched pass for both SDKs. New behavior has new tests.
4. `pnpm spellcheck` passes (add real words to `cspell.json`, or `// cspell:words foo` for one file).
5. Changed files are formatted with oxfmt (2 spaces, double quotes, 100 columns).
6. UI changes are seen running for both SDKs: run the relevant specs in Playwright UI mode (`--ui`) or headed. The plain test app (`pnpm e2e vite`) talks to the real API with a fake organization, so it renders no blocks and proves nothing on its own.
7. Public API changes have TSDoc and are exported from both SDK entry points; the PR says which docs pages on flows.sh need an update.
8. **A security review of the full diff, every time**, before anything is committed, pushed or opened as a PR: untrusted HTML and sanitizing, CSP (inline scripts or styles), what is sent to the API and stored in the browser, identity verification, new dependencies, and nothing private in this public repo. In Claude Code, run the `security-review` skill. Fix every finding or explain in the PR why it doesn't apply.
9. Your summary says what you ran and what you could not check.

## Code style

- TypeScript strict with `noUncheckedIndexedAccess`. No `any` without a reason in a comment.
- `import type` for type only imports (lint enforced). Named exports only; default exports only where a tool requires them (`React.lazy`, config files).
- File names are kebab case (`flows-provider.tsx`, `use-running-tours.ts`); hooks live in `hooks/use-*.ts`. React components are typed `const Name: FC<Props> = ...`. Explicit return types on exported functions.
- Lit components render to light DOM (`createRenderRoot() { return this; }`) so the global CSS applies.
- Suppress lint only with a reason: `// oxlint-disable-next-line <rule> - <reason>`.
- **Comments are rare.** Default to none: names and small functions say what the code does. Add one only where a reader would otherwise get it wrong: a non obvious reason, a constraint or invariant, a browser or framework workaround (link the issue), a gotcha. Public exports get TSDoc (see [Public API is a contract](#public-api-is-a-contract)).
- Comments describe the code as it is now, never how it got there: no "changed from", "now uses", "previously", "fixed", and no references to the task, review or conversation. History belongs in the commit message and PR.
- Don't restate the code, narrate steps or label sections. No commented out code; a `TODO` links an issue. When you change code, fix or delete the comments it makes wrong.

## Commits, PRs and releases

- Commit messages and PR titles are checked by commitlint (Conventional Commits, header at most 100 characters). Allowed scopes: `js`, `js-components`, `react`, `react-components`. **The scope is the published packages whose bundle changes**, comma separated: a fix in `shared` that ships in both SDKs is `fix(js,react): jitter websocket reconnect delay`. Changes that ship nothing (e2e tests, examples, CI, docs) have no scope: `test: ...`, `chore: ...`, `docs: ...`. PRs target `main` and are squash merged.
- Fill in the PR template: TSDoc and exported types, tests, manual check in each SDK for larger UI changes, security review, linked issue, docs.
- **Never bump versions or edit changelogs in a PR.** Releases are a manual GitHub Actions run per package by a maintainer. The changelog lives on flows.sh/changelog.
- After a release, example apps are bumped by hand in a separate `chore:` PR.
- The `pre-push` hook runs `pnpm pre-push`. Never bypass hooks with `--no-verify`.

## Keeping these guides current

These guides are part of the code, and an out of date guide makes the next agent do worse work.

- When your change makes anything in an `AGENTS.md` or `CLAUDE.md` wrong (a command, script, path, port, env var or convention), fix the guide in the same change.
- When you hit something the next agent would get wrong (a gotcha, a missing step, a documented command that doesn't work), add it to the closest guide in the same change, not to memory or a separate notes file. This repo is public, so the same rules as the rest of this file apply: nothing private.
- Keep them short and checkable: exact commands, real paths, and the reason behind each rule. Delete rules that no longer apply.
