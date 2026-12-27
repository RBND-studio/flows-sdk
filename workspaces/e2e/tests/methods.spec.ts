import type { WorkflowsResponse } from "@flows/shared";
import { expect, test } from "./fixtures";
import { mockBlocksEndpoint } from "./utils";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(
    (url) => url.pathname === "/ws/sdk/block-updates",
    () => {},
  );

  await mockBlocksEndpoint(page, []);
});

const run = (packageName: string) => {
  test(`${packageName} - resetAllWorkflowsProgress should call event endpoint`, async ({
    page,
  }) => {
    await page.goto(`/${packageName}.html`);

    const req = page.waitForRequest((req) => {
      const body = req.postDataJSON();
      const headers = req.headers();
      return (
        req.url() === "https://api.flows-cloud.com/v2/sdk/events" &&
        /@flows\/[^@]*@\d+\.\d+.\d+/.test(headers["x-flows-version"] ?? "") &&
        body.organizationId === "orgId" &&
        body.userId === "testUserId" &&
        body.environment === "prod" &&
        body.name === "reset-progress" &&
        body.workflowId === undefined
      );
    });
    await page.getByRole("button", { name: "resetAllWorkflowsProgress" }).click();
    await req;
  });
  test(`${packageName} - resetWorkflowProgress should call event endpoint`, async ({ page }) => {
    await page.goto(`/${packageName}.html`);

    const req = page.waitForRequest((req) => {
      const body = req.postDataJSON();
      const headers = req.headers();
      return (
        req.url() === "https://api.flows-cloud.com/v2/sdk/events" &&
        /@flows\/[^@]*@\d+\.\d+.\d+/.test(headers["x-flows-version"] ?? "") &&
        body.organizationId === "orgId" &&
        body.userId === "testUserId" &&
        body.environment === "prod" &&
        body.name === "reset-progress" &&
        body.workflowId === "my-workflow-id"
      );
    });
    await page.getByRole("button", { name: "resetWorkflowProgress" }).click();
    await req;
  });
  test(`${packageName} - startWorkflow should call event endpoint`, async ({ page }) => {
    await page.goto(`/${packageName}.html`);

    const req = page.waitForRequest((req) => {
      const body = req.postDataJSON();
      const headers = req.headers();
      return (
        req.url() === "https://api.flows-cloud.com/v2/sdk/events" &&
        /@flows\/[^@]*@\d+\.\d+.\d+/.test(headers["x-flows-version"] ?? "") &&
        body.organizationId === "orgId" &&
        body.userId === "testUserId" &&
        body.environment === "prod" &&
        body.name === "workflow-start" &&
        body.blockKey === "my-start-block"
      );
    });
    await page.getByRole("button", { name: "startWorkflow" }).click();
    await req;
  });
  test(`${packageName} - fetchWorkflows should call api`, async ({ page }) => {
    await page.goto(`/${packageName}.html`);
    const req = page.waitForRequest((req) => {
      const body = req.postDataJSON();
      const headers = req.headers();
      return (
        req.url() === "https://api.flows-cloud.com/v2/sdk/workflows" &&
        /@flows\/[^@]*@\d+\.\d+.\d+/.test(headers["x-flows-version"] ?? "") &&
        body.userId === "testUserId" &&
        body.environment === "prod" &&
        body.organizationId === "orgId"
      );
    });
    await page.getByText("fetchWorkflows", { exact: true }).click();
    await req;
  });
  test(`${packageName} - fetchWorkflows should return null dates`, async ({ page }) => {
    const json: WorkflowsResponse = {
      workflows: [
        {
          id: "not-started",
          workflow_status: "enabled",
          frequency: "once",
          user_state: "not-started",
          entered_at: null,
          exited_at: null,
        },
        {
          id: "in-progress",
          workflow_status: "enabled",
          frequency: "once",
          user_state: "in-progress",
          entered_at: "2026-01-01T00:00:00.000Z",
          exited_at: null,
        },
      ],
    };
    await page.route("**/v2/sdk/workflows", (route) => route.fulfill({ json }));
    await page.goto(`/${packageName}.html`);
    await page.getByText("fetchWorkflows", { exact: true }).click();
    await expect(page.locator(".workflows")).toHaveText(JSON.stringify(json.workflows));
  });
};

run("js");
run("react");
