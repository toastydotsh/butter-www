import { getAssetText, getLatest } from "./releases";

/** An install script, as the latest release published it. */
export async function installerResponse(name: "install.sh" | "install.ps1"): Promise<Response> {
  const latest = await getLatest();
  const script = latest && (await getAssetText(latest, name));
  if (!script) {
    return new Response(`There's no ${name} in a butter release yet.\n`, { status: 404 });
  }
  return new Response(script, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
