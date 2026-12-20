# butter-www

The website for [butter](https://github.com/toastydotsh/butter), at
[butter-vcs.com](https://butter-vcs.com). It's an [Astro](https://astro.build)
site on Cloudflare Workers, deployed with the
[Cloudflare CLI](https://developers.cloudflare.com/cf/).

The blog is prerendered. The home page, the download page, and the install
scripts are rendered by the Worker from butter's GitHub releases, cached at
the edge for five minutes, so a new release shows up without a deploy. If
GitHub fails, as when it rate-limits, the Worker uses its last answer from
the past day.

## Develop

You need Node.js 22 or later.

```sh
npm ci
npm run dev
```

## How it fits together

| Path | What it is |
| --- | --- |
| `src/lib/releases.ts` | Reads releases and checksums from GitHub, with edge caching |
| `src/lib/platforms.ts` | The builds each release publishes, by asset name |
| `src/lib/client.ts` | Detects the visitor's platform in the browser |
| `src/pages/download.astro` | The download page, with a picker for system and processor |
| `src/pages/install.sh.ts`, `install.ps1.ts` | The latest release's install scripts |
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

Every push to `main` deploys. The workflow deploys with
the `CLOUDFLARE_API_TOKEN` repository secret, a token that can edit Workers
scripts and routes in the account `cloudflare.config.ts` names. Without it,
the workflow builds and checks the site but doesn't deploy.

To deploy by hand:

```sh
npm run deploy
```
