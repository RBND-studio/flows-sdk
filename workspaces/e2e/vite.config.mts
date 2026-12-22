import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  root: "./pages",
  build: {
    rolldownOptions: {
      input: {
        main: resolve(__dirname, "pages/index.html"),
        js: resolve(__dirname, "pages/js.html"),
        react: resolve(__dirname, "pages/react.html"),
      },
    },
  },
  appType: "mpa",
  server: {
    host: "0.0.0.0",
    port: 3000,
  },
  preview: {
    host: "0.0.0.0",
    port: 3000,
    // Blocks `style` attributes and `<style>` elements, as many customers do. The Playwright tests
    // run against this server. The dev server injects CSS with `<style>` elements, so it has no CSP.
    headers: { "Content-Security-Policy": "style-src 'self' 'report-sample'" },
  },
});
