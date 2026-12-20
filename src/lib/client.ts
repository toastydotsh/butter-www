// What pages do in the browser: work out the visitor's platform, and copy
// commands.

import { PLATFORMS, type Arch, type Os, type Platform } from "./platforms";

interface UserAgentData {
  platform: string;
  getHighEntropyValues?(hints: string[]): Promise<{ architecture?: string }>;
}

declare global {
  interface Navigator {
    userAgentData?: UserAgentData;
  }
}

export interface Detected {
  os?: Os;
  arch: Arch;
}

function detectOs(text: string): Os | undefined {
  if (/android|iphone|ipad/i.test(text)) {
    return undefined;
  }
  if (/win/i.test(text)) {
    return "windows";
  }
  if (/mac/i.test(text)) {
    return "macos";
  }
  if (/linux|x11|cros/i.test(text)) {
    return "linux";
  }
  return undefined;
}

export async function detect(): Promise<Detected> {
  const data = navigator.userAgentData;
  const os = detectOs(data?.platform || navigator.userAgent);
  // butter's only macOS build is for Apple silicon, and Safari hides the
  // architecture anyway.
  if (os === "macos") {
    return { os, arch: "aarch64" };
  }
  if (data?.getHighEntropyValues) {
    try {
      const { architecture } = await data.getHighEntropyValues(["architecture"]);
      if (architecture) {
        return { os, arch: architecture === "arm" ? "aarch64" : "x86_64" };
      }
    } catch {
      // Fall back to the user agent string.
    }
  }
  const arm = /aarch64|arm64|\barm/i.test(navigator.userAgent);
  return { os, arch: arm ? "aarch64" : "x86_64" };
}

/** The build for `os` and `arch`, or else any build for `os`. */
export function findPlatform(os: Os, arch: Arch): Platform | undefined {
  return (
    PLATFORMS.find((platform) => platform.os === os && platform.arch === arch) ??
    PLATFORMS.find((platform) => platform.os === os)
  );
}

/** Copies the text of each `[data-copy]` button's target when clicked. */
export function enableCopyButtons(root: ParentNode = document): void {
  for (const button of root.querySelectorAll<HTMLButtonElement>("[data-copy]")) {
    button.hidden = !navigator.clipboard;
    button.addEventListener("click", async () => {
      const target = document.getElementById(button.dataset.copy ?? "");
      if (!target?.textContent) {
        return;
      }
      await navigator.clipboard.writeText(target.textContent.trim());
      const label = button.textContent;
      button.textContent = "Copied";
      setTimeout(() => {
        button.textContent = label;
      }, 1500);
    });
  }
}
