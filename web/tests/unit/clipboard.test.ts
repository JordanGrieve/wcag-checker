import { afterEach, describe, expect, it, vi } from "vitest";
import { copyText } from "@/lib/clipboard";

/** A page just real enough for the older way of copying: one field, and what had focus before. */
class FakeElement {
  focus = vi.fn();
}

function fakePage(execCommand: () => boolean) {
  const field = {
    value: "",
    readOnly: false,
    className: "",
    focus: vi.fn(),
    setSelectionRange: vi.fn(),
    remove: vi.fn(),
  };
  const before = new FakeElement();
  vi.stubGlobal("HTMLElement", FakeElement);
  vi.stubGlobal("document", {
    activeElement: before,
    createElement: () => field,
    body: { append: vi.fn() },
    execCommand,
  });
  return { field, before };
}

describe("copyText", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses the browser's clipboard when it is allowed", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await expect(copyText("color: #707070;")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith("color: #707070;");
  });

  it("falls back to selecting the text when there is no clipboard, and puts focus back", async () => {
    vi.stubGlobal("navigator", {});
    const { field, before } = fakePage(() => true);
    await expect(copyText("color: #707070;")).resolves.toBe(true);
    expect(field.value).toBe("color: #707070;");
    expect(field.setSelectionRange).toHaveBeenCalledWith(0, 15);
    expect(field.remove).toHaveBeenCalled();
    expect(before.focus).toHaveBeenCalled();
  });

  it("says it didn't work when both ways are refused, and still tidies up", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("refused")) } });
    const refused = fakePage(() => false);
    await expect(copyText("x")).resolves.toBe(false);
    expect(refused.field.remove).toHaveBeenCalled();
    const thrown = fakePage(() => {
      throw new Error("not supported");
    });
    await expect(copyText("x")).resolves.toBe(false);
    expect(thrown.field.remove).toHaveBeenCalled();
    expect(thrown.before.focus).toHaveBeenCalled();
  });
});
