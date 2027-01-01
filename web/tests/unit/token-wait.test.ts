// The scans waiting for a bot-check token (components/useBotCheck.tsx): each wait ends with the
// token or, after the limit, without one, and leaves nothing behind either way: no timer still
// running, no waiter still listed.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tokenWaits } from "@/lib/token-wait";

describe("tokenWaits", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("hands every waiting scan the token, and clears each one's timer", async () => {
    const waits = tokenWaits(30_000);
    const first = waits.wait();
    const second = waits.wait();
    expect(waits.waiting()).toBe(2);
    expect(vi.getTimerCount()).toBe(2);

    waits.answer("token-1");
    await expect(first).resolves.toBe("token-1");
    await expect(second).resolves.toBe("token-1");
    expect(waits.waiting()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives up after the limit without a token, and forgets that wait", async () => {
    const waits = tokenWaits(30_000);
    const slow = waits.wait();
    vi.advanceTimersByTime(29_999);
    expect(waits.waiting()).toBe(1);
    vi.advanceTimersByTime(1);
    await expect(slow).resolves.toBeNull();
    expect(waits.waiting()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);

    // A token that comes later goes to the scans waiting then, not to the one that gave up.
    const next = waits.wait();
    waits.answer("token-2");
    await expect(next).resolves.toBe("token-2");
  });

  it("runs no clock while the person has a box to tick, whichever came first", async () => {
    const waits = tokenWaits(30_000);
    const before = waits.wait();
    waits.pause();
    const during = waits.wait();
    vi.advanceTimersByTime(3_600_000);
    expect(waits.waiting()).toBe(2);

    // The box has gone without a token yet: each scan has the whole wait again, and no longer.
    waits.resume();
    vi.advanceTimersByTime(29_999);
    expect(waits.waiting()).toBe(2);
    vi.advanceTimersByTime(1);
    await expect(before).resolves.toBeNull();
    await expect(during).resolves.toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives a paused scan its token, and leaves no timer to start again", async () => {
    const waits = tokenWaits(30_000);
    const ticking = waits.wait();
    waits.pause();
    waits.answer("token-3");
    await expect(ticking).resolves.toBe("token-3");
    waits.resume();
    expect(vi.getTimerCount()).toBe(0);
  });
});
