// The builds each butter release publishes. Asset names don't carry the
// version, so the same name finds a platform's build in every release.

export type Os = "macos" | "linux" | "windows";
export type Arch = "aarch64" | "x86_64";

export interface Platform {
  os: Os;
  arch: Arch;
  target: string;
  asset: string;
}

export const OS_NAMES: Record<Os, string> = {
  macos: "macOS",
  linux: "Linux",
  windows: "Windows",
};

export const ARCH_NAMES: Record<Arch, string> = {
  aarch64: "ARM64",
  x86_64: "x86_64",
};

export const PLATFORMS: Platform[] = [
  {
    os: "macos",
    arch: "aarch64",
    target: "aarch64-apple-darwin",
    asset: "butter-aarch64-apple-darwin.tar.gz",
  },
  {
    os: "linux",
    arch: "x86_64",
    target: "x86_64-unknown-linux-musl",
    asset: "butter-x86_64-unknown-linux-musl.tar.gz",
  },
  {
    os: "linux",
    arch: "aarch64",
    target: "aarch64-unknown-linux-musl",
    asset: "butter-aarch64-unknown-linux-musl.tar.gz",
  },
  {
    os: "windows",
    arch: "x86_64",
    target: "x86_64-pc-windows-msvc",
    asset: "butter-x86_64-pc-windows-msvc.zip",
  },
  {
    os: "windows",
    arch: "aarch64",
    target: "aarch64-pc-windows-msvc",
    asset: "butter-aarch64-pc-windows-msvc.zip",
  },
];

export const INSTALL_SH = "curl -fsSL https://butter-vcs.com/install.sh | sh";
export const INSTALL_WGET = "wget -qO- https://butter-vcs.com/install.sh | sh";
export const INSTALL_PS1 = "irm https://butter-vcs.com/install.ps1 | iex";

export function platformName(platform: Platform): string {
  if (platform.os === "macos") {
    return "macOS (Apple silicon)";
  }
  return `${OS_NAMES[platform.os]} (${ARCH_NAMES[platform.arch]})`;
}
