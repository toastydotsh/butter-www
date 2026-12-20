import type { Release } from "./releases";

/** The SHA-256 of each of a release's files, from its SHA256SUMS. */
export async function getChecksums(release: Release | undefined): Promise<Map<string, string>> {
  const sums = new Map<string, string>();
  const asset = release?.assets.find((asset) => asset.name === "SHA256SUMS");
  if (!asset) {
    return sums;
  }
  const response = await fetch(asset.url, { headers: { "User-Agent": "butter-www" } });
  if (!response.ok) {
    throw new Error(`GitHub answered ${response.status} for ${asset.url}`);
  }
  for (const line of (await response.text()).split("\n")) {
    const [hash, name] = line.trim().split(/\s+\*?/);
    if (hash && name) {
      sums.set(name, hash);
    }
  }
  return sums;
}
