# butter-www

The website for [butter](https://github.com/toastydotsh/butter), at
[butter-vcs.com](https://butter-vcs.com). It's an [Astro](https://astro.build)
site, deployed to Cloudflare Workers as static assets with the
[Cloudflare CLI](https://developers.cloudflare.com/cf/).

## Develop

You need Node.js 22 or later.

```sh
npm ci
npm run dev
```

The build reads butter's releases from the GitHub API. Set `GITHUB_TOKEN` to
avoid the anonymous rate limit:

```sh
GITHUB_TOKEN=$(gh auth token) npm run build
```

## How it fits together

| Path | What it is |
| --- | --- |
| `src/lib/releases.ts` | Reads releases from GitHub at build time |
| `src/lib/platforms.ts` | The builds each release publishes, by asset name |
| `src/lib/client.ts` | Detects the visitor's platform, and checks GitHub for a newer release |
| `src/pages/download.astro` | The download page, with a picker for system and processor |
| `src/pages/install.sh.ts`, `install.ps1.ts` | The install scripts, copied from the latest release |
| `src/content/blog/` | Blog posts, in Markdown |

## Write a blog post

Add a Markdown file to `src/content/blog/`. Its name becomes the URL:

```md
---
title: The post's title
description: One sentence for the list and the feed.
date: 2026-12-20
author: Your name
---
```

## Deploy

Every push to `main` deploys, and so does an hourly run, so a new butter
release reaches the site without a change here. The workflow deploys with
the `CLOUDFLARE_API_TOKEN` repository secret, a token that can edit Workers
scripts and routes in the account `cloudflare.config.ts` names. Without it,
the workflow builds and checks the site but doesn't deploy.

To deploy by hand:

```sh
npm run deploy
```
