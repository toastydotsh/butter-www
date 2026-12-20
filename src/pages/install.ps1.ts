import { installer } from "../lib/installers";

export async function GET() {
  return new Response(await installer("install.ps1"));
}
