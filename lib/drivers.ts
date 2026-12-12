import "server-only";
import { checkDriversToken, driversToken } from "./auth";
import { getSettings, setSetting } from "./db";

/** The current version of the drivers' link (starts at 1; "New link" adds one). */
export async function driversVersion() {
  const s = await getSettings().catch(() => ({}) as Record<string, { v: string }>);
  return Math.max(1, Number(s.drivers_link?.v) || 1);
}

export async function driversPath() {
  return `/drivers/${driversToken(await driversVersion())}`;
}

export async function validDriversToken(t: string) {
  return checkDriversToken(t, await driversVersion());
}

export async function newDriversLink() {
  await setSetting("drivers_link", String((await driversVersion()) + 1));
}
