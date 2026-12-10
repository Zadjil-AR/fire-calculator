import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4173/fire-calculator/";

export default defineConfig({
  testDir: "./tests",
  use: { baseURL, browserName: "chromium", locale: "en-US" },
  webServer: {
    command: "bundle exec jekyll serve --source docs --destination _site --host 127.0.0.1 --port 4173 --no-watch",
    env: { JEKYLL_ENV: "production" },
    url: baseURL,
  },
});
