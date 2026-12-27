import { globSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { COMPONENT_STATES, SURVEY } from "../component-states";
import { expect, test } from "../fixtures";
import { KNOWN_DIFFERENCES } from "../known-sdk-differences";
import { expectKnownDifference, expectSameInBothSdks, openInBothSdks, runStep } from "../parity";
import { getSurvey, mockBlocksEndpoint } from "../utils";

for (const state of COMPONENT_STATES) {
  test(`js and react - ${state.name}`, async ({ context, page }, testInfo) => {
    const pages = await openInBothSdks(context, page, state);
    await expectSameInBothSdks(pages, state, testInfo);
    for (const step of state.steps ?? []) {
      await test.step(step.name, async () => {
        await runStep(pages, state, step);
        await expectSameInBothSdks(pages, state, testInfo);
      });
    }
  });
}

for (const known of KNOWN_DIFFERENCES) {
  test(`js and react - known difference: ${known.reason}`, async ({ context, page }) => {
    const state = COMPONENT_STATES.find(({ name }) => name === known.state);
    if (!state) throw new Error(`There is no state "${known.state}"`);
    const steps = state.steps ?? [];
    const cause = steps.findIndex(({ name }) => known.when === `after "${name}"`);
    if (known.when.startsWith("after") && cause === -1)
      throw new Error(`"${state.name}" has no step for ${known.when}`);

    const pages = await openInBothSdks(context, page, state);
    for (const step of steps.slice(0, cause + 1)) await runStep(pages, state, step, known);
    await expectKnownDifference(pages, state, known);
  });
}

for (const packageName of ["js", "react"]) {
  test(`${packageName} - end screen closes by itself`, async ({ page }) => {
    await page.routeWebSocket(
      (url) => url.pathname === "/ws/sdk/block-updates",
      () => {},
    );
    const block = getSurvey(
      [{ id: "question", type: "end-screen", title: "Done", description: "", optional: false }],
      { data: { autoCloseAfterSubmit: true } },
    );
    await mockBlocksEndpoint(page, [block]);
    const completed = page.waitForRequest(
      (request) =>
        request.url().endsWith("/v2/sdk/events") &&
        request.postDataJSON().blockId === block.id &&
        request.postDataJSON().propertyKey === "complete",
    );
    await page.goto(`/${packageName}.html`);
    // Sent by the end screen 3 seconds after it renders
    await completed;
    await expect(page.locator(SURVEY)).toHaveCount(0);
  });
}

for (const packageName of ["js-components", "react-components"]) {
  test(`${packageName} - every component is in COMPONENT_STATES`, () => {
    const src = resolve(__dirname, `../../../${packageName}/src`);
    const components = ["components", "tour-components", "survey-components"].flatMap((directory) =>
      globSync(`${directory}/**/*.{ts,tsx}`, { cwd: src }).flatMap((file) =>
        Array.from(
          readFileSync(resolve(src, file), "utf8").matchAll(/^export const (BasicsV2\w+)/gm),
          ([, name]) => `${directory}/${name}`,
        ),
      ),
    );
    const tested = COMPONENT_STATES.flatMap(({ blocks }) => blocks).flatMap((block) => {
      if (block.type === "survey") return `survey-components/${block.componentType}`;
      if (block.type === "component") return `components/${block.componentType}`;
      return block.tourBlocks!.map((step) => `tour-components/${step.componentType}`);
    });
    expect(components.sort()).toEqual(Array.from(new Set(tested)).sort());
  });
}
