import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://butter-vcs.com",
  trailingSlash: "never",
  build: {
    format: "file",
  },
});
