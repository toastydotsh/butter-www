import { installerResponse } from "../lib/installers";

export const prerender = false;

export function GET() {
  return installerResponse("install.ps1");
}
