import cloudflare from "@astrojs/cloudflare";
import { defineConfig } from "astro/config";

// Pages are prerendered unless they say otherwise. The ones that show
// releases are rendered by the Worker, so they're current without a deploy.
export default defineConfig({
  site: "https://butter-vcs.com",
  trailingSlash: "never",
  build: {
    format: "file",
  },
  adapter: cloudflare({
    imageService: "passthrough",
  }),
  // Nothing here needs sessions, so no KV namespace is made for them.
  session: false,
  // Code blocks use the site's own colors.
  markdown: {
    syntaxHighlight: false,
  },
});
