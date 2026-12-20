import { defineConfig } from "cf/config";

// The Astro adapter sets the Worker's entrypoint and static assets.
export default defineConfig({
  accountId: "3384f0c121186684d1ff5ba91cb5b23a",
  worker: {
    name: "butter-www",
    compatibilityDate: "2026-12-01",
    domains: ["butter-vcs.com", "www.butter-vcs.com"],
  },
});
