import type { Metadata } from "next"

import { ScanPage } from "@/components/sentria/scan-page"

/* The phone's page for a delivery (PH-SCAN): public, opened from the square code on the computer. The key is after the #
 * of the address, so the server never sees it. The camera is allowed on this page only (next.config.mjs). */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
}

export default function Page() {
  return <ScanPage />
}
