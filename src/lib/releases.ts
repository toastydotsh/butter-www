// butter's releases, read from GitHub by the Worker when a page is asked
// for. Answers are cached at the edge for a few minutes, so a new release
// shows within that time and GitHub sees few requests.

export const REPO = "toastydotsh/butter";
export const REPO_URL = `https://github.com/${REPO}`;

/** How long an answer from GitHub is used before asking again. */
const FRESH_SECONDS = 300;

/** How long an answer is kept to fall back on when GitHub fails. */
const STALE_SECONDS = 86_400;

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

function fromGitHub(release: GitHubRelease): Release {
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

/**
 * The body at `url`, from the edge cache while it's fresh. When GitHub
 * fails, as when it rate-limits, the last answer it gave is used instead.
 */
async function cachedText(url: string): Promise<string> {
  const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  const fresh = new Request(url);
  const stale = new Request(`${url}#stale`);
  const hit = await cache?.match(fresh);
  if (hit) {
    return hit.text();
  }

  const response = await fetch(url, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": "butter-www" },
  });
  if (!response.ok) {
    const fallback = await cache?.match(stale);
    if (fallback) {
      return fallback.text();
    }
    throw new Error(`GitHub answered ${response.status} for ${url}`);
  }
  const text = await response.text();
  const keep = (seconds: number) =>
    new Response(text, { headers: { "Cache-Control": `public, max-age=${seconds}` } });
  await Promise.all([cache?.put(fresh, keep(FRESH_SECONDS)), cache?.put(stale, keep(STALE_SECONDS))]);
  return text;
}

/** Every published release, newest first. */
export async function getReleases(): Promise<Release[]> {
  const text = await cachedText(`https://api.github.com/repos/${REPO}/releases?per_page=30`);
  const releases = JSON.parse(text) as GitHubRelease[];
  return releases.filter((release) => !release.draft).map(fromGitHub);
}

/** The newest release that isn't a prerelease, or else the newest one. */
export async function getLatest(): Promise<Release | undefined> {
  const releases = await getReleases();
  return releases.find((release) => !release.prerelease) ?? releases[0];
}

/** The text of one of a release's files, such as an install script. */
export async function getAssetText(release: Release, name: string): Promise<string | undefined> {
  const asset = release.assets.find((asset) => asset.name === name);
  return asset && cachedText(asset.url);
}

/** The SHA-256 of each of a release's files, from its SHA256SUMS. */
export async function getChecksums(release: Release | undefined): Promise<Map<string, string>> {
  const sums = new Map<string, string>();
  const text = release && (await getAssetText(release, "SHA256SUMS"));
  for (const line of (text ?? "").split("\n")) {
    const [hash, name] = line.trim().split(/\s+\*?/);
    if (hash && name) {
      sums.set(name, hash);
    }
  }
  return sums;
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
  if (bytes < 100 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
