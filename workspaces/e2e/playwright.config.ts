import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  /* Run tests in files in parallel */
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* One retry on CI, so a test that fails and then passes is reported as flaky. */
  retries: process.env.CI ? 1 : 0,
  /* Each CI job runs one browser on a public repository's ubuntu-latest runner, which has 4 vCPUs. */
  workers: process.env.CI ? 4 : undefined,
  reporter: process.env.CI ? [["dot"], ["github"], ["html", { open: "never" }]] : "list",
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    baseURL: "http://localhost:3000",

    /* Keeps the trace of every failed attempt, including the first attempt of a flaky test. */
    trace: "retain-on-failure",
  },
  expect: {
    toHaveScreenshot: {
      // One browser and one system, so the names don't need them
      pathTemplate: "{testDir}/screenshots/{arg}{ext}",
      // The default of 0.2 doesn't notice #fafafa in place of #ffffff
      threshold: 0.01,
      maxDiffPixels: 20,
    },
  },
  webServer: {
    command: "npm run vite build && npm run vite preview",
    url: "http://localhost:3000",
  },

  /* Configure projects for major browsers */
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },

    {
      name: "firefox",
      use: { ...devices["Desktop Firefox"] },
    },

    {
      name: "webkit",
      use: { ...devices["Desktop Safari"] },
    },

    /* Test against mobile viewport. */
    // {
    //   name: 'Mobile Chrome',
    //   use: { ...devices['Pixel 5'] },
    // },
    // {
    //   name: 'Mobile Safari',
    //   use: { ...devices['iPhone 12'] },
    // },

    /* Test against branded browsers. */
    // {
    //   name: 'Microsoft Edge',
    //   use: { ...devices['Desktop Edge'], channel: 'msedge' },
    // },
    // {
    //   name: 'Google Chrome',
    //   use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    // },
  ],
});
