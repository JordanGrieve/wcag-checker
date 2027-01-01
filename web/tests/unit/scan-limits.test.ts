// The scan limit the landing page states is the one the scanner enforces.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { SCANS_AN_HOUR } from "../../src/lib/scan-limits";
import { earlierScanText } from "../../src/lib/words";

const settings = readFileSync(resolve(__dirname, "../../../service/src/main/resources/application.properties"), "utf8");

it("says how often the scanner scans the same address", () => {
  expect(settings).toMatch(/^probe\.api\.cache-window=1h\r?$/m);
  const said = earlierScanText({ ageSeconds: 720, scanAgainSeconds: 2880 }, "scan", false);
  expect(said.before).toContain("at most once an hour");
});

it("says how many scans an hour the scanner allows one address", () => {
  expect(settings).toMatch(/^probe\.api\.rate-limit\.window=1h\r?$/m);
  expect(/^probe\.api\.rate-limit\.max=(\d+)\r?$/m.exec(settings)?.[1]).toBe(String(SCANS_AN_HOUR));
});
