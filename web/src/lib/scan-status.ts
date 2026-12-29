// Whether this build of the site offers the hosted scan, decided once here from two settings read
// at build time. Both are written out in full so Next.js can put their values in.
//
// - NEXT_PUBLIC_PROBE_API: the scanner's address. Unset, the hosted scan hasn't opened yet.
// - NEXT_PUBLIC_SCAN_CLOSED: set while the scanner is shut for days rather than moments, so the
//   site says so at once and offers no box that can't work (in December 2026 it offered one for
//   nine days, and told people to try again in a few minutes). The day it should open again, as
//   2027-01-01, or any other word ("yes") when nobody knows. Unset it, and redeploy, to reopen.
import { scanApiBase } from "./scan-api";

/** The scanner is closed: `until` is the day it should open again (YYYY-MM-DD), or null when that isn't known. */
export interface ScanClosed {
  until: string | null;
}

/** NEXT_PUBLIC_SCAN_CLOSED as what it says, or null when the scanner is open. */
export function scanClosed(value: string | undefined): ScanClosed | null {
  const trimmed = value?.trim() ?? "";
  if (trimmed === "") return null;
  return { until: isDay(trimmed) ? trimmed : null };
}

/** True for a real day written YYYY-MM-DD: Date.parse alone takes 2027-02-30 for 2 March. */
function isDay(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const time = Date.parse(text);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(text);
}

export const SCAN_CLOSED = scanClosed(process.env.NEXT_PUBLIC_SCAN_CLOSED);

/** The scanner's address, or null when this build offers no hosted scan: not open yet, or closed. */
export const SCAN_API = SCAN_CLOSED === null ? scanApiBase(process.env.NEXT_PUBLIC_PROBE_API) : null;
