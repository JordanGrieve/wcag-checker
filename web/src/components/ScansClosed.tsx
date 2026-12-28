// What a scan's and a check's page say while the scanner is closed for days (lib/scan-status.ts):
// at once, without asking a scanner that isn't there.
import { EXAMPLE_PATH } from "@/lib/links";
import type { ScanClosed } from "@/lib/scan-status";
import { SCAN_UNAVAILABLE, scanClosedText } from "@/lib/words";
import { ScanBand } from "./ScanBand";
import { SiteLink } from "./ui/SiteLink";
import { Unavailable } from "./ui/Unavailable";

export function ScansClosed({ closed }: { closed: ScanClosed }) {
  return (
    <ScanBand>
      <h1>{SCAN_UNAVAILABLE.heading}</h1>
      <Unavailable>
        {scanClosedText(closed, "saved")} Until then, <SiteLink href={EXAMPLE_PATH}>see an example report</SiteLink>.
      </Unavailable>
    </ScanBand>
  );
}
