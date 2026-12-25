import type { Basket } from "@/lib/order-check"

/* The order file a wholesaler's website takes (F-SITEFILE). The site lists it, with what it has and has not, and
 * one button there puts it in the cart, so nobody types the order again. A product goes in by its short code (CIP, 7 digits) only: a name alone could bring the wrong medicine, so a product
 * without a code is named on the screen instead. SentrIA sends no order: the person does. */

/** The sites whose file is known, by address. U.B.PHAR: read on its own page and its example file, 2026-12-25. */
const SITES: Record<string, { page: string }> = { "ubphar.com": { page: "https://www.ubphar.com/recherche/" } }

export type SiteFile = {
  /** The page of the site that takes the file. */
  page: string
  name: string
  text: string
  count: number
  boxes: number
  /** The products left out: no code is known. */
  missing: string[]
}
/** The short code of each product, as the API sends it. */
export type Codes = Record<string, string | null | undefined>

const host = (site: string) => {
  try {
    return new URL(site).hostname.replace(/^www\./, "")
  } catch {
    return ""
  }
}
export const takesFile = (site: string | null) => (site ? (SITES[host(site)] ?? null) : null)

/** A name the file can hold: one line, no separator, letters of its old alphabet, and no start a spreadsheet would run. */
const plain = (name: string) =>
  name
    .replace(/œ/g, "oe").replace(/Œ/g, "OE").replace(/[\u2018\u2019]/g, "'").replace(/[\u2013\u2014]/g, "-")
    .replace(/[^\s\u0020-\u007e\u00a0-\u00ff]/g, "")
    .replace(/[;"\s]+/g, " ")
    .replace(/^[\s=+\-@]+/, "")
    .trim()
    .slice(0, 120)

export function siteFile(site: string | null, basket: Basket, codes: Codes, today = new Date()): SiteFile | null {
  const takes = takesFile(site)
  if (!takes || !site) return null
  const known = basket.filter((item) => /^\d{7}$/.test(codes[item.product] ?? "") && Number.isInteger(item.qty) && item.qty > 0)
  const missing = basket.filter((item) => !known.includes(item)).map((item) => item.product)
  const rows = known.map((item) => `;${codes[item.product]};${plain(item.product)};${item.qty}`)
  return {
    page: takes.page,
    name: `sentria-${host(site).split(".")[0]}-${today.toLocaleDateString("sv-SE")}.csv`,
    text: ["Code Article;Code CIP;Nom;Quantité", ...rows, ""].join("\r\n"),
    count: known.length,
    boxes: known.reduce((sum, item) => sum + item.qty, 0),
    missing,
  }
}

/** One byte a letter (ISO-8859-1), like the site's example. `plain` leaves nothing else. */
export const fileBytes = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0))

/** The Chrome helper (chrome-helper/) marks the page it can hear. */
export const helperIsThere = () => document.documentElement.dataset.sentriaCart === "1"

/** Hands the file to the helper, which puts it in the site's cart. */
export const giveToHelper = (file: SiteFile, lang: "fr" | "en") =>
  window.postMessage({ type: "sentria-cart", page: file.page, name: file.name, text: file.text, missing: file.missing, lang }, window.location.origin)

export function saveFile(file: SiteFile) {
  const url = URL.createObjectURL(new Blob([fileBytes(file.text)], { type: "text/csv" }))
  const link = document.createElement("a")
  link.href = url
  link.download = file.name
  link.click()
  URL.revokeObjectURL(url)
}
