import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { unexplained } from "../abbreviations";

describe("the words page", () => {
  it.each(["rules.json", "wcag.json"])("explains every abbreviation in content/%s", (file) => {
    const words = readFileSync(new URL(`../../../content/${file}`, import.meta.url), "utf-8");
    expect(unexplained([words])).toEqual([]);
  });

  it("finds one nothing explains", () => {
    expect(unexplained(["Sent as XML, or several XMLs."])).toEqual(["XML"]);
  });

  it("takes one spelled out where it is used, and leaves alone what a page under scan said", () => {
    expect(unexplained(["the European Disability Forum (EDF)", "The EDF says so"])).toEqual([]);
    expect(unexplained(["paragraph “Order number ORD2026”"])).toEqual([]);
  });
});
