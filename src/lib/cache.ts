// Text from GitHub, read by the Worker when a page is asked for. Answers
// are cached at the edge for a few minutes, so changes on GitHub show within
// that time and GitHub sees few requests.

/** How long an answer from GitHub is used before asking again. */
const FRESH_SECONDS = 300;

/** How long an answer is kept to fall back on when GitHub fails. */
const STALE_SECONDS = 86_400;

/**
 * The body at `url`, from the edge cache while it's fresh. When GitHub
 * fails, as when it rate-limits, the last answer it gave is used instead.
 */
export async function cachedText(url: string): Promise<string> {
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
