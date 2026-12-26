import type { Basket } from "@/lib/order-check"
import { orderBytes, writeOrder, type OrderFormat } from "@/lib/order-format"

/* The order as the file a wholesaler's site takes (F-SITEFILE), so nobody types it again. The layout comes from the example
 * file the pharmacy gave for that wholesaler, or is known here for U.B.PHAR. A product goes in by its code only: a name alone
 * could bring the wrong medicine, so a product without a code is named on the screen instead. SentrIA sends no order. */

/** U.B.PHAR's file, from its own page and example, and tried there on 2026-12-25. */
const UBPHAR: OrderFormat = {
  sep: ";", letters: "latin1", crlf: true, ext: "csv", quoted: false, head: true,
  columns: [{ title: "Code Article", kind: "empty" }, { title: "Code CIP", kind: "short" }, { title: "Nom", kind: "name" }, { title: "Quantité", kind: "qty" }],
}
/** Sites whose layout, and the page that takes the file, are known. */
const KNOWN: Record<string, { page: string; format: OrderFormat }> = { "ubphar.com": { page: "https://www.ubphar.com/recherche/", format: UBPHAR } }

/** The codes of each product, as the API sends them. */
export type Codes = Record<string, { cip?: string | null; ean?: string | null } | undefined>
export type Target = { name: string; site: string | null; file?: OrderFormat | null }
export type SiteFile = {
  /** Where the file goes, or null for a wholesaler without a website. */
  page: string | null
  /** The site and its buttons are known: the steps name them, and the Chrome helper presses the first of them. */
  known: boolean
  name: string
  text: string
  letters: OrderFormat["letters"]
  count: number
  /** The products left out: no code this file goes by. */
  missing: string[]
}

const host = (site: string | null) => {
  try {
    return site ? new URL(site).hostname.replace(/^www\./, "") : ""
  } catch {
    return ""
  }
}
export const knownSite = (site: string | null) => (Object.hasOwn(KNOWN, host(site)) ? KNOWN[host(site)] : null)
const slug = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30)

export function siteFile(to: Target, basket: Basket, codes: Codes, today = new Date()): SiteFile | null {
  const known = knownSite(to.site)
  const format = known?.format ?? to.file
  if (!format) return null
  const has = (kind: "short" | "long") => format.columns.some((c) => c.kind === kind)
  const lines = basket.map((item) => {
    const { cip, ean } = codes[item.product] ?? {}
    const code = { short: has("short") && /^\d{7}$/.test(cip ?? "") ? cip : null, long: has("long") && /^\d{8,14}$/.test(ean ?? "") ? ean : null }
    return { ...item, ...code, ok: Boolean(code.short || code.long) && Number.isInteger(item.qty) && item.qty > 0 }
  })
  const kept = lines.filter((l) => l.ok)
  return {
    page: known?.page ?? to.site,
    known: Boolean(known),
    name: `sentria-${known ? host(to.site).split(".")[0] : slug(to.name) || "order"}-${today.toLocaleDateString("sv-SE")}.${format.ext}`,
    text: writeOrder(format, kept),
    letters: format.letters,
    count: kept.length,
    missing: lines.filter((l) => !l.ok).map((l) => l.product),
  }
}

/** The Chrome helper (chrome-helper/) marks the page it can hear. */
export const helperIsThere = () => document.documentElement.dataset.sentriaCart === "1"

/** Hands the file to the helper, which puts it on the site: U.B.PHAR, or any other the person allowed there. */
export const giveToHelper = (file: SiteFile, lang: "fr" | "en") =>
  window.postMessage({ type: "sentria-cart", page: file.page, name: file.name, text: file.text, letters: file.letters, count: file.count, missing: file.missing, lang }, window.location.origin)

export function saveFile(file: SiteFile) {
  const url = URL.createObjectURL(new Blob([orderBytes(file.text, file.letters)], { type: "text/csv" }))
  const link = document.createElement("a")
  link.href = url
  link.download = file.name
  link.click()
  URL.revokeObjectURL(url)
}
