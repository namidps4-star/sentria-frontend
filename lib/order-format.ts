/* What a wholesaler's order file looks like (F-SITEFILE), learnt from the example its site gives. The columns are found by
 * their values, their titles only help, and a person confirms. Only the layout is kept: never the rows of the example. */

/** What goes in a column. `same`: what the example has there, on every line (a client number). */
export type Kind = "short" | "long" | "name" | "qty" | "same" | "empty"
export type Column = { title: string; kind: Kind; same?: string }
export type OrderFormat = {
  sep: ";" | "\t" | "," | "|"
  /** `ascii`: the example has no accent, so nobody knows how the site writes them: they are taken off. */
  letters: "ascii" | "latin1" | "utf8" | "utf8-bom"
  crlf: boolean
  ext: "csv" | "txt"
  /** The names stand between quotes. */
  quoted: boolean
  /** The first line is titles. */
  head: boolean
  columns: Column[]
}
export type Example = { format: OrderFormat; /** The first line of the example, to recognise a column by. */ sample: string[] }
export type ExampleProblem = "excel" | "big" | "columns"

const SEPS = [";", "\t", ",", "|"] as const
const KINDS: Kind[] = ["short", "long", "name", "qty", "same", "empty"]
const MAX_BYTES = 1_000_000
const MAX_COLUMNS = 30
const MAX_TEXT = 80

/** The 7-digit code (CIP, ACL): its last digit checks the others. */
export const isShort = (v: string) => /^\d{7}$/.test(v) && Number(v) > 0 && [...v.slice(0, 6)].reduce((sum, d, i) => sum + Number(d) * (i + 2), 0) % 11 === Number(v[6])
/** The code under the bars of a box (EAN, CIP13, GTIN). */
export function isLong(v: string): boolean {
  if (!/^(\d{8}|\d{12,14})$/.test(v) || Number(v) === 0) return false
  const sum = [...v.slice(0, -1)].reverse().reduce((s, d, i) => s + Number(d) * (i % 2 ? 1 : 3), 0)
  return (10 - (sum % 10)) % 10 === Number(v.at(-1))
}
const isCount = (v: string) => /^\d{1,7}$/.test(v)

/** One line into its cells. A cell between quotes may hold the separator. */
function cells(line: string, sep: string): string[] {
  const out: string[] = []
  let cell = ""
  let inside = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === '"' && inside && line[i + 1] === '"') { cell += c; i++ }
    else if (c === '"' && (inside || !cell.trim())) inside = !inside
    else if (c === sep && !inside) { out.push(cell); cell = "" }
    else cell += c
  }
  return [...out, cell].map((v) => v.trim())
}

function decode(bytes: Uint8Array): { text: string; letters: OrderFormat["letters"] } {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return { text: new TextDecoder().decode(bytes.slice(3)), letters: "utf8-bom" }
  if (bytes.every((b) => b < 128)) return { text: String.fromCharCode(...bytes.slice(0, 60_000)), letters: "ascii" }
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), letters: "utf8" }
  } catch {
    return { text: Array.from(bytes, (b) => String.fromCharCode(b)).join(""), letters: "latin1" }
  }
}

const words = (title: string) => title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
const says = {
  long: (t: string) => /\bean|gtin|barre|barcode|cip ?-?13|13/.test(t),
  short: (t: string) => /\bcip|\bacl/.test(t) && !/13/.test(t),
  qty: (t: string) => /\bq(uan)?ti?t|qty|\bqte|boite|nombre|\bnb\b/.test(t),
  name: (t: string) => /\bnom|name|design|libel|label|produit|product|descri|article/.test(t) && !/code|ref|\bid\b|num/.test(t),
}
const share = (values: string[], test: (v: string) => boolean) => (values.length ? values.filter(test).length / values.length : 0)

/** The kind of each column. One column of names and one of boxes at most; what is not sure stays empty. */
function guess(titles: string[], rows: string[][]): Column[] {
  const columns = titles.map((title, i) => ({ title, t: words(title), values: rows.map((r) => r[i] ?? "").filter(Boolean), kind: "empty" as Kind }))
  for (const c of columns) {
    if (c.values.length ? share(c.values, isLong) >= 0.6 : says.long(c.t)) c.kind = "long"
    else if (c.values.length ? share(c.values, isShort) >= 0.6 : says.short(c.t)) c.kind = "short"
  }
  const free = () => columns.filter((c) => c.kind === "empty")
  const counts = free().filter((c) => share(c.values, isCount) === 1 || !c.values.length)
  const qty = counts.find((c) => says.qty(c.t)) ?? counts.filter((c) => c.values.length && !/code|ref|num|client|prix|price/.test(c.t)).at(-1)
  if (qty) qty.kind = "qty"
  const wordy = free().filter((c) => (c.values.length ? share(c.values, (v) => /\p{L}{3}/u.test(v)) >= 0.6 : says.name(c.t)))
  const long = (c: (typeof columns)[number]) => c.values.reduce((sum, v) => sum + v.length, 0) / (c.values.length || 1)
  const name = wordy.find((c) => says.name(c.t)) ?? wordy.filter((c) => share(c.values, (v) => v.includes(" ")) >= 0.5).sort((a, b) => long(b) - long(a))[0]
  if (name) name.kind = "name"
  return columns.map(({ title, kind }) => ({ title, kind }))
}

/** Reads the example file of a site. Nothing leaves the browser. */
export function readExample(bytes: Uint8Array, fileName: string): Example | ExampleProblem {
  if ((bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0xd0 && bytes[1] === 0xcf) || /\.xlsx?$/i.test(fileName)) return "excel"
  if (bytes.length > MAX_BYTES) return "big"
  const { text, letters } = decode(bytes)
  if (text.includes("\0")) return "columns"
  const lines = text.split(/\r?\n/).filter((l) => l.replace(/[;,|\s]/g, "")).slice(0, 200)
  if (!lines.length) return "columns"

  // The separator that cuts most lines in the same number of pieces.
  const [sep, wide] = SEPS.map((s) => {
    const n = cells(lines[0], s).length
    return [s, n > 1 && lines.filter((l) => cells(l, s).length === n).length >= lines.length * 0.6 ? n : 0] as const
  }).sort((a, b) => b[1] - a[1])[0]
  if (wide < 2 || wide > MAX_COLUMNS) return "columns"

  const table = lines.map((l) => cells(l, sep))
  // Titles have no number standing alone; a line of an order always has one, its boxes.
  const head = !table[0].some((v) => /^\d+$/.test(v))
  const rows = head ? table.slice(1) : table
  const titles = Array.from({ length: wide }, (_, i) => (head ? table[0][i] : "").slice(0, MAX_TEXT))
  const sample = Array.from({ length: wide }, (_, i) => rows.map((r) => r[i]).find(Boolean) ?? "")
  const format: OrderFormat = {
    sep, letters, head, crlf: text.includes("\r\n"), ext: /\.txt$/i.test(fileName) ? "txt" : "csv",
    quoted: lines.slice(head ? 1 : 0).some((l) => l.includes('"')), columns: guess(titles, rows),
  }
  return { format, sample }
}

/** Enough to order: a code to know the product by, and the boxes. A name alone could bring the wrong medicine. */
export const isComplete = (columns: Column[]) =>
  columns.some((c) => c.kind === "short" || c.kind === "long") && columns.filter((c) => c.kind === "qty").length === 1

/** A saved layout, or null when it is not one. */
export function parseFormat(raw: unknown): OrderFormat | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as Record<string, unknown>
  const columns = Array.isArray(r.columns) ? r.columns : []
  if (!SEPS.includes(r.sep as ";") || !["ascii", "latin1", "utf8", "utf8-bom"].includes(r.letters as string) || columns.length < 2 || columns.length > MAX_COLUMNS) return null
  const text = (v: unknown) => (typeof v === "string" ? v.replace(/[\r\n]/g, " ").slice(0, MAX_TEXT) : "")
  const clean = columns.map((c): Column => {
    const kind = KINDS.includes(c?.kind) ? (c.kind as Kind) : "empty"
    return { title: text(c?.title), kind, ...(kind === "same" ? { same: text(c?.same) } : {}) }
  })
  if (!isComplete(clean)) return null
  return { sep: r.sep as OrderFormat["sep"], letters: r.letters as OrderFormat["letters"], crlf: r.crlf === true, ext: r.ext === "txt" ? "txt" : "csv", quoted: r.quoted === true, head: r.head === true, columns: clean }
}

/** A text the file can hold: one line, no separator, letters it knows, and no start a spreadsheet would run. */
function plain(text: string, format: OrderFormat): string {
  let out = text.replace(/œ/g, "oe").replace(/Œ/g, "OE").replace(/[\u2018\u2019]/g, "'").replace(/[\u2013\u2014]/g, "-")
  if (format.letters === "ascii") out = out.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\s\u0020-\u007e]/g, "")
  if (format.letters === "latin1") out = out.replace(/[^\s\u0020-\u007e\u00a0-\u00ff]/g, "")
  return out.split(format.sep).join(" ").replace(/[;"\s]+/g, " ").replace(/^[\s=+\-@]+/, "").trim().slice(0, 120)
}

export type Line = { product: string; qty: number; short?: string | null; long?: string | null }

/** The file, as its bytes will be read. */
export function writeOrder(format: OrderFormat, lines: Line[]): string {
  const cell = (c: Column, line: Line) => {
    if (c.kind === "short") return line.short ?? ""
    if (c.kind === "long") return line.long ?? ""
    if (c.kind === "qty") return String(line.qty)
    const text = c.kind === "name" ? plain(line.product, format) : c.kind === "same" ? plain(c.same ?? "", format) : ""
    return format.quoted && text ? `"${text}"` : text
  }
  const rows = lines.map((line) => format.columns.map((c) => cell(c, line)).join(format.sep))
  const titles = format.columns.map((c) => c.title.split(format.sep).join(" ").replace(/"/g, "")).join(format.sep)
  return [...(format.head ? [titles] : []), ...rows, ""].join(format.crlf ? "\r\n" : "\n")
}

export function orderBytes(text: string, letters: OrderFormat["letters"]): Uint8Array<ArrayBuffer> {
  if (letters === "utf8" || letters === "utf8-bom") return new Uint8Array(new TextEncoder().encode(letters === "utf8-bom" ? `\ufeff${text}` : text))
  return Uint8Array.from(text, (letter) => letter.charCodeAt(0))
}
