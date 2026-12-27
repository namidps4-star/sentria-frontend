import type { Metadata } from "next"
import { headers } from "next/headers"
import { notFound } from "next/navigation"

import { PracticeSite } from "@/components/sentria/practice-site"
import { isTestLink } from "@/lib/order-example"
import { PRACTICE_PAGES } from "@/lib/practice"

/* The made-up site of the example's wholesaler A (F-PRACTICE): to try an order, and the Chrome add-on, to the end with no
 * real order. On a test link only: the app's own address answers "not found". */
export const metadata: Metadata = { title: "Practice wholesaler", robots: { index: false, follow: false } }

type Props = { params: Promise<{ page?: string[] }>; searchParams: Promise<{ lang?: string | string[] }> }

export default async function Page({ params, searchParams }: Props) {
  const host = ((await headers()).get("host") ?? "").replace(/:\d+$/, "")
  const { page = ["home"] } = await params
  const shown = PRACTICE_PAGES.find((one) => page.length === 1 && one === page[0])
  if (!isTestLink(host) || !shown) notFound()

  return <PracticeSite page={shown} lang={(await searchParams).lang === "en" ? "en" : "fr"} />
}
