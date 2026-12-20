---
title: "butter 0.1.0: first builds for macOS, Linux, and Windows"
description: The first release of butter ships prebuilt binaries for five platforms and one-line installers.
date: 2026-12-20
author: The butter team
---

butter is version control for codebases where people and AI agents work at the
same time. Git and jj assume one person, one working copy, and occasional
commits. Agent work breaks each of those assumptions: several agents write at
once, each makes hundreds of small edits, and someone has to review what they
produced.

Until now, trying butter meant building it from source. 0.1.0 is the first
release with prebuilt binaries.

## Install it

On macOS or Linux:

```sh
curl -fsSL https://butter-vcs.com/install.sh | sh
```

On Windows, in PowerShell:

```powershell
irm https://butter-vcs.com/install.ps1 | iex
```

Both scripts check the download against the release's SHA-256 checksums. Then
run `butter setup`, which asks for your name and email, which agent harnesses
you use, and which shells to add integration to. It shows what it will change
before changing anything.

Or pick a file on the [download page](/download).

## Platforms

| System | Processors |
| --- | --- |
| macOS | Apple silicon |
| Linux | x86_64 and ARM64, linked statically, so any distribution runs them |
| Windows | x86_64 and ARM64 |

This is butter's first release for Windows, and some things work differently
there:

- There's no filesystem watcher yet, so each command scans the working copy.
- Windows has no executable bit, so files keep the one they were recorded with.
- Checking out a symlink needs Developer Mode.

## What's in it

The local core, workspaces, timelines, and the filesystem watcher are done:

- **Workspaces.** `butter workspace add` gives each agent its own directory and
  working-copy commit. `butter peek` shows what another workspace is changing.
- **Timelines.** Hooks for Claude Code, Codex, OpenCode, and Pi record your
  prompts, the agent's tool calls and replies, and the edits in between.
  `butter timeline` shows the story behind a change, with secrets redacted.
- **Undo.** Every operation is logged, and `butter undo` and `butter redo` only
  affect the workspace you run them in.

Review and sync are in progress. Signed reviews, trust grants, and secret
scanning work today; sync with hosts that implement the
[protocol](https://github.com/toastydotsh/butter/blob/main/docs/protocol.md) is
waiting on a first run against toasty.sh.

The [design](https://github.com/toastydotsh/butter/blob/main/docs/design.md)
covers how it all works, and what's left.

## Every release from here

Each tag now builds butter for all five platforms and publishes the archives,
their checksums, and the install scripts to
[GitHub releases](https://github.com/toastydotsh/butter/releases). This site
reads them from there, so the download page always offers the newest build.
