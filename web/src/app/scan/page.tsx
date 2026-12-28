import type { Metadata } from "next";
import { ScanPage } from "@/components/ScanPage";
import { SCAN_API } from "@/lib/scan-status";
import { NOT_INDEXED } from "@/lib/site";

export const metadata: Metadata = {
  title: "Scanning a page",
  // One person's scan, reached only from its own link.
  robots: NOT_INDEXED,
};

// A hosted scan's progress, then its report: /scan/?id=<id> (FRONTEND-PLAN §5). The id is in
// the query because the site is a static export.
export default function Scan() {
  return <ScanPage api={SCAN_API} mode="scan" />;
}
