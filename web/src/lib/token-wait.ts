// Scans waiting for a bot-check token (components/useBotCheck.tsx). Each wait ends one of two
// ways, and either way leaves nothing behind: the token comes (every waiting scan gets it and
// its timer is cleared), or the time runs out (that scan goes without one and is taken off the
// list, so a later token doesn't go to it). No time runs while the person has a box to tick:
// finding it and ticking it takes as long as it takes them (WCAG 2.2.3).

export interface TokenWaits {
  /** The next token, or null after `limitMs` without one. */
  wait(): Promise<string | null>;
  /** Hands `token` (null: none is coming) to every scan waiting now. */
  answer(token: string | null): void;
  /** The person has a box to tick: no wait runs out until `resume`. */
  pause(): void;
  /** The box has gone: every scan still waiting has the whole of `limitMs` again. */
  resume(): void;
  /** How many scans are waiting. */
  waiting(): number;
}

interface Wait {
  resolve: (token: string | null) => void;
  /** Undefined while paused. */
  timer: ReturnType<typeof setTimeout> | undefined;
}

export function tokenWaits(limitMs: number): TokenWaits {
  const waits = new Set<Wait>();
  let paused = false;
  const startTimer = (entry: Wait) => {
    clearTimeout(entry.timer);
    entry.timer = setTimeout(() => {
      waits.delete(entry);
      entry.resolve(null);
    }, limitMs);
  };
  return {
    wait() {
      return new Promise((resolve) => {
        const entry: Wait = { resolve, timer: undefined };
        waits.add(entry);
        if (!paused) startTimer(entry);
      });
    },
    pause() {
      paused = true;
      for (const entry of waits) {
        clearTimeout(entry.timer);
        entry.timer = undefined;
      }
    },
    resume() {
      paused = false;
      for (const entry of waits) startTimer(entry);
    },
    answer(token) {
      const now = [...waits];
      waits.clear();
      for (const { resolve, timer } of now) {
        clearTimeout(timer);
        resolve(token);
      }
    },
    waiting: () => waits.size,
  };
}
