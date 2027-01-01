// Whether the site offers the hosted scan (lib/scan-status.ts), and what it says while the scanner
// is closed. The components are drawn here rather than in a browser: the closed state is a build
// setting, and a third build of the site for it would add minutes to every CI run.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CheckPage } from "@/components/CheckPage";
import { ScanBox } from "@/components/ScanBox";
import { ScanPage } from "@/components/ScanPage";
import { scanClosed } from "@/lib/scan-status";
import { scanClosedText } from "@/lib/words";
import { bannedWordsIn } from "../wording";

describe("scanClosed", () => {
  it("is open when the setting is missing or blank", () => {
    expect(scanClosed(undefined)).toBeNull();
    expect(scanClosed("")).toBeNull();
    expect(scanClosed("  ")).toBeNull();
  });

  it("is closed until the day it names, or until nobody knows when", () => {
    expect(scanClosed(" 2027-01-01 ")).toEqual({ until: "2027-01-01" });
    expect(scanClosed("yes")).toEqual({ until: null });
    // Not real days, so none is promised.
    expect(scanClosed("2027-02-30")).toEqual({ until: null });
    expect(scanClosed("2027-13-01")).toEqual({ until: null });
    expect(scanClosed("1 January")).toEqual({ until: null });
  });
});

describe("SCAN_API", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  async function scanApiWith(closed: string): Promise<string | null> {
    vi.stubEnv("NEXT_PUBLIC_PROBE_API", "https://api.example.com");
    vi.stubEnv("NEXT_PUBLIC_SCAN_CLOSED", closed);
    vi.resetModules();
    return (await import("@/lib/scan-status")).SCAN_API;
  }

  it("is the scanner's address while it is open, and nothing while it is closed", async () => {
    expect(await scanApiWith("")).toBe("https://api.example.com");
    expect(await scanApiWith("2027-01-01")).toBeNull();
  });
});

describe("what the site says while the scanner is closed", () => {
  const closed = { until: "2027-01-01" };

  it("names the day, or says it isn't known, with no verdict words", () => {
    expect(scanClosedText(closed, "scan")).toBe(
      "Scanning is closed for now because of a problem on WCAG Checker's side. It should open again around 1 January 2027.",
    );
    expect(scanClosedText({ until: null }, "scan")).toMatch(/It will open again once that is fixed\.$/);
    expect(scanClosedText(closed, "saved")).toContain("saved reports can’t be shown either");
    for (const what of ["scan", "saved"] as const)
      expect(bannedWordsIn(scanClosedText(closed, what), true)).toEqual([]);
  });

  it("switches the scan box off and ties the reason to the field", () => {
    const html = renderToStaticMarkup(createElement(ScanBox, { api: null, closed }));
    expect(html).toMatch(/<input[^>]*id="scan-url"[^>]*disabled=""[^>]*aria-describedby="scan-off"/);
    expect(html).toMatch(/<p id="scan-off"[^>]*>Scanning is closed for now/);
    expect(html).not.toContain("The hosted scan is coming");
  });

  it("says so at once on a scan's, a saved report's and a check's page", () => {
    for (const page of [
      createElement(ScanPage, { api: null, closed, mode: "scan" }),
      createElement(ScanPage, { api: null, closed, mode: "permalink" }),
      createElement(CheckPage, { api: null, closed }),
    ]) {
      const html = renderToStaticMarkup(page);
      expect(html).toContain("<h1>Scans are unavailable</h1>");
      expect(html).toContain("around 1 January 2027");
      // The build adds the last slash (next.config.ts, trailingSlash).
      expect(html).toMatch(/href="\/example\/?"/);
    }
  });
});
