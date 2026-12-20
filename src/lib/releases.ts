// butter's releases, read from GitHub when the site is built. Pages also
// ask GitHub again in the browser, so a release published after the build
// shows without waiting for the next deploy.

export const REPO = "toastydotsh/butter";
export const REPO_URL = `https://github.com/${REPO}`;

export interface Asset {
  name: string;
  size: number;
  url: string;
}

export interface Release {
  tag: string;
  version: string;
  name: string;
  date: string;
  url: string;
  prerelease: boolean;
  assets: Asset[];
}

interface GitHubRelease {
  tag_name: string;
  name: string | null;
  published_at: string | null;
  html_url: string;
  draft: boolean;
  prerelease: boolean;
  assets: { name: string; size: number; browser_download_url: string }[];
}

export function fromGitHub(release: GitHubRelease): Release {
  return {
    tag: release.tag_name,
    version: release.tag_name.replace(/^v/, ""),
    name: release.name || release.tag_name,
    date: release.published_at ?? "",
    url: release.html_url,
    prerelease: release.prerelease,
    assets: release.assets.map((asset) => ({
      name: asset.name,
      size: asset.size,
      url: asset.browser_download_url,
    })),
  };
}

let cached: Promise<Release[]> | undefined;

/** Every published release, newest first. */
export function getReleases(): Promise<Release[]> {
  cached ??= fetchReleases();
  return cached;
}

async function fetchReleases(): Promise<Release[]> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "butter-www",
  };
  // CI passes a token so builds don't share the anonymous rate limit.
  const token = process.env.GITHUB_TOKEN;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=30`, {
    headers,
  });
  if (!response.ok) {
    throw new Error(`GitHub answered ${response.status} for ${REPO}'s releases`);
  }
  const releases = (await response.json()) as GitHubRelease[];
  return releases.filter((release) => !release.draft).map(fromGitHub);
}

/** The newest release that isn't a prerelease, or else the newest one. */
export async function getLatest(): Promise<Release | undefined> {
  const releases = await getReleases();
  return releases.find((release) => !release.prerelease) ?? releases[0];
}

export function formatDate(iso: string): string {
  if (!iso) {
    return "";
  }
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatSize(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
