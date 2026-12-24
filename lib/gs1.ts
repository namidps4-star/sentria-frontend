/* What a box code says (PH-SCAN). The long barcode is a product number and nothing else. The small square code on a
 * medicine is GS1: a product number, and often the lot and the expiry date, each behind its own two-digit label. */

export type Box = { code: string; batch: string | null; expiry: string | null }

const GS = "\u001d"
/** Labels whose value always has the same length. Any other value runs to the next separator. */
const FIXED: Record<string, number> = { "00": 18, "01": 14, "02": 14, "11": 6, "12": 6, "13": 6, "15": 6, "16": 6, "17": 6, "20": 2 }

/** The code as the API keeps it, or null when its check digit is wrong. 13 digits under the bars and 14 in the square are
 * the same product: a leading zero is dropped. */
export function cleanCode(raw: string): string | null {
  const text = raw.trim()

  if (!/^(\d{8}|\d{12,14})$/.test(text) || /^0+$/.test(text)) return null

  const digits = [...text].map(Number)
  const last = digits.pop() as number
  const total = digits.reverse().reduce((sum, d, i) => sum + d * (i % 2 === 0 ? 3 : 1), 0)

  if ((10 - (total % 10)) % 10 !== last) return null
  if (text.length === 14 && text[0] === "0") return text.slice(1)

  return text.length === 12 ? `0${text}` : text
}

const pad = (n: number) => String(n).padStart(2, "0")
const lastDay = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()

/** YYMMDD as an ISO date. Day 00 is the whole month: good until its last day. */
function readDate(value: string): string | null {
  if (!/^\d{6}$/.test(value)) return null

  const year = 2000 + Number(value.slice(0, 2)), month = Number(value.slice(2, 4))
  if (month < 1 || month > 12) return null

  const day = Number(value.slice(4)) || lastDay(year, month)
  return day <= lastDay(year, month) ? `${year}-${pad(month)}-${pad(day)}` : null
}

/** The product, lot and date in what the camera read, or null when it is not a product code. */
export function readBox(text: string): Box | null {
  const plain = cleanCode(text)
  if (plain) return { code: plain, batch: null, expiry: null }

  let rest = text.replace(/^\][A-Za-z]\d/, "")
  let code: string | null = null, batch: string | null = null, expiry: string | null = null

  while (rest) {
    if (rest[0] === GS) {
      rest = rest.slice(1)
      continue
    }

    const label = rest.slice(0, 2)
    if (!/^\d\d$/.test(label)) break

    const size = FIXED[label]
    const end = size ? 2 + size : rest.indexOf(GS) < 0 ? rest.length : rest.indexOf(GS)
    const value = rest.slice(2, end)

    if (size && value.length < size) break
    if (label === "01") code = cleanCode(value)
    if (label === "17") expiry = readDate(value)
    if (label === "10" && /^[\x20-\x7e]{1,20}$/.test(value)) batch = value.trim() || null

    rest = rest.slice(end)
  }

  return code ? { code, batch, expiry } : null
}

/** What a person types from the box, as MM/YYYY while they type. */
export function typeMonth(text: string): string {
  const digits = text.replace(/\D/g, "").slice(0, 6)
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits
}

/** MM/YYYY as the last day of that month, or null. */
export function monthEnd(typed: string): string | null {
  const m = /^(\d{2})\/(20\d{2})$/.exec(typed)
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) return null

  return `${m[2]}-${m[1]}-${pad(lastDay(Number(m[2]), Number(m[1])))}`
}

/** An ISO date as printed on a box: MM/YYYY. */
export const shortDate = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(0, 4)}`
