// The samples beside a fix that clears failures: the text as it is now and with the fix.
import type { GroupView } from "@/lib/derive";
import { SwatchPair } from "./Swatch";

/**
 * A contrast fix's samples: the text now, an arrow and the text with its fix, each with its
 * contrast, and what the level needs. For several texts the numbers are the lowest measured, so
 * they say so. A rule's fix has nothing to draw. `note` adds where the numbers come from.
 */
export function FixSamples({ group, note }: { group: GroupView; note?: string | undefined }) {
  if (group.kind !== "contrast" || group.sample === null) return null;
  const { now, fixed, needs } = group.sample;
  return (
    <div className="fix-samples">
      <p className="fix-samples-pair">
        <SwatchPair now={now} fixed={fixed ?? undefined} />
      </p>
      <p className="fix-samples-needs">
        {needs}.{group.count > 1 && " Numbers are the lowest measured."}
        {note !== undefined && ` ${note}`}
      </p>
    </div>
  );
}
