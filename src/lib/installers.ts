import { REPO, getLatest } from "./releases";

/**
 * An install script, as the latest release published it. Before the first
 * release, the copy on butter's main branch.
 */
export async function installer(name: "install.sh" | "install.ps1"): Promise<string> {
  const latest = await getLatest();
  const published = latest?.assets.find((asset) => asset.name === name)?.url;
  const url = published ?? `https://raw.githubusercontent.com/${REPO}/main/packaging/install/${name}`;
  const response = await fetch(url, { headers: { "User-Agent": "butter-www" } });
  if (!response.ok) {
    throw new Error(`GitHub answered ${response.status} for ${url}`);
  }
  return response.text();
}
