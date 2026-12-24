import { activeSiteId } from "@/lib/active-site"
import { API_BASE, apiFetch } from "@/lib/api"
import type { Tx } from "@/lib/i18n"
import { at, post, read, type Line } from "@/lib/scan"

/* The stock count with a radio reader (PH-RFID). Two jobs: say which box each new label is on, then count. The API keeps
 * both; the browser only holds the labels a count has read and not sent yet, so a dead network loses nothing. */

export type Box = { product: string; batch: string | null; expiry: string | null }
export type Pile = Box & { id: string; boxes: number; scan_id: string | null; line_key: string | null; created_at: string }
export type Seen = Record<string, Box | null>
export type ScanLine = Line & { labelled: number }

export type Summary = { boxes: number; good: number; to_see: number }
export type Count = { id: string; status: "open" | "closed"; list_date: string | null; created_at: string; closed_at: string | null; summary: Summary | null; read?: number }
export type Counts = { persisted: boolean; list_date: string | null; list_products: number; open: Count | null; closed: Count[] }

export type State = "less" | "more" | "by_hand" | "unseen" | "good"
export type ResultLine = { product: string; listed: number; found: number; hand: number | null; gap: number; state: State; on_list: boolean; labelled: number; shelves: string[] }
export type Dated = Box & { expired: boolean; boxes: number; shelves: string[] }
export type Result = {
  boxes: number
  unknown: number
  good: number
  states: Record<Exclude<State, "good">, number>
  lines: ResultLine[]
  lines_count: number
  dates: Dated[]
  dates_count: number
  no_label: { products: number; boxes: number }
}
export type Finished = Count & { result: Result }

/** The API takes this many labels in one call, and in one pile. */
export const AT_ONCE = 150

const here = () => {
  const site = activeSiteId()
  return site ? { site_id: site } : {}
}
const call = <T>(path: string, method: string, body?: object) =>
  read<T>(apiFetch(body ? `${API_BASE}${path}` : at(path), body ? { ...post({ ...body, ...here() }), method } : { method }))
const id = encodeURIComponent

/* ---- labels and boxes ---- */

export const fetchPiles = () => call<{ persisted: boolean; piles: Pile[] }>("/tag-piles", "GET")
export const lookTags = (tags: string[]) => call<{ tags: Seen }>("/tags/look", "POST", { tags })
export const undoPile = (pile: string) => call<{ undone: boolean }>(`/tag-piles/${id(pile)}`, "DELETE")
export const fetchScanLines = (scan: string) => call<{ id: string; lines: ScanLine[] }>(`/tags/scan/${id(scan)}`, "GET")

export type What = { scan_id: string; line_key: string } | { product: string; batch: string | null; expiry: string | null }
export const linkPile = (pile_id: string, what: What, tags: string[]) => call<Pile>("/tag-piles", "POST", { pile_id, ...what, boxes: tags.length, tags })

export async function searchProducts(typed: string): Promise<string[]> {
  const site = activeSiteId()
  const answer = await read<{ products: string[] }>(apiFetch(`${API_BASE}/tags/products?q=${id(typed)}${site ? `&site_id=${id(site)}` : ""}`))
  return answer.ok ? answer.body.products : []
}

/* ---- the count ---- */

export const fetchCounts = () => call<Counts>("/tag-counts", "GET")
export const startCount = () => call<Count>("/tag-counts", "POST", {})
export const fetchCount = (count: string) => call<Finished>(`/tag-counts/${id(count)}`, "GET")
export const dropCount = (count: string) => call<{ dropped: boolean }>(`/tag-counts/${id(count)}`, "DELETE")
export const closeCount = (count: string) => call<Finished>(`/tag-counts/${id(count)}/close`, "POST")
export const sendReads = (count: string, shelf: string, tags: string[]) => call<{ read: number; tags: Seen }>(`/tag-counts/${id(count)}/reads`, "PUT", { shelf, tags })
export const sendHand = (count: string, product: string, quantity: number | null) => call<{ quantity: number | null }>(`/tag-counts/${id(count)}/hand`, "PUT", { product, quantity })

/** A label read in this browser: the shelf it was first seen at, whether the server has it, and its product once known. */
export type Read = { shelf: string; sent: boolean; product?: string | null }
export type Kept = { shelf: string; reads: Map<string, Read> }

const keyOf = (count: string) => `sentria_rfid_${count}`

export function readKept(count: string): Kept | null {
  try {
    const kept = JSON.parse(window.localStorage.getItem(keyOf(count)) ?? "null")
    return Array.isArray(kept?.reads) ? { shelf: String(kept.shelf), reads: new Map(kept.reads) } : null
  } catch {
    return null
  }
}

export function writeKept(count: string, kept: Kept | null): void {
  try {
    if (kept) window.localStorage.setItem(keyOf(count), JSON.stringify({ shelf: kept.shelf, reads: [...kept.reads] }))
    else window.localStorage.removeItem(keyOf(count))
  } catch {
    /* A full or blocked store: the labels still go to the server. */
  }
}

/** The next labels to send: one shelf at a time, at most AT_ONCE. */
export function nextToSend(reads: Map<string, Read>): { shelf: string; tags: string[] } | null {
  let shelf: string | null = null
  const tags: string[] = []

  for (const [tag, one] of reads) {
    if (one.sent || (shelf !== null && one.shelf !== shelf)) continue
    shelf = one.shelf
    tags.push(tag)
    if (tags.length === AT_ONCE) break
  }
  return shelf === null ? null : { shelf, tags }
}

/** "Shelf 2" after "Shelf 1", "A3" after "A2"; a name with no number at its end is kept, for the person to change. */
export const nextShelf = (name: string) => name.replace(/\d+$/, (n) => String(Number(n) + 1))

/* ---- words ---- */

export const boxCount = (n: number, tx: Tx) => tx(`${n} ${Math.abs(n) >= 2 ? "boîtes" : "boîte"}`, `${n} ${Math.abs(n) === 1 ? "box" : "boxes"}`)

/** Refusals of the API that every part of the page can meet, in words. */
export function problemWords(code: string, tx: Tx): string {
  switch (code) {
    case "plan_required": return tx("L'inventaire au lecteur est inclus à partir de l'offre Pro.", "The count with a reader is included from the Pro plan.")
    case "network": return tx("Pas de connexion. Rien n'est perdu, réessayez.", "No connection. Nothing is lost, try again.")
    case "list_missing": return tx("Envoyez d'abord la liste de stock de votre logiciel.", "Send the stock list of your software first.")
    case "count_closed":
    case "count_unknown": return tx("Cet inventaire est déjà terminé ou supprimé, sur un autre appareil.", "This count was already finished or removed, on another device.")
    case "count_limit": return tx("Trop d'inventaires aujourd'hui.", "Too many counts today.")
    case "count_full": return tx("Cet inventaire est trop grand. Terminez-le et commencez-en un autre.", "This count is too big. Finish it and start another one.")
    case "product_unknown": return tx("Ce produit n'est pas dans votre liste de stock.", "This product is not on your stock list.")
    case "line_full": return tx("C'est plus de boîtes que dans la livraison scannée.", "That is more boxes than in the scanned delivery.")
    default: return tx("Ça n'a pas marché. Réessayez dans un instant.", "That did not work. Try again in a moment.")
  }
}

/** The result for Excel. A name that starts like a formula gets a quote in front, so a spreadsheet does not run it. */
export function resultCsv(result: Result, tx: Tx): string {
  const by = tx(";", ",")
  const cell = (v: string | number | null) => {
    const text = typeof v === "number" ? String(v).replace(".", tx(",", ".")) : (v ?? "")
    return `"${(typeof v === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`
  }
  const head = [tx("Produit", "Product"), tx("Logiciel", "Software"), tx("Lecteur", "Reader"), tx("À la main", "By hand"), tx("Écart", "Gap"), tx("À faire", "To do"), tx("Rayons", "Shelves")]
  const rows = result.lines.map((l) => [l.product, l.listed, l.found, l.hand, l.state === "by_hand" ? null : l.gap, todo(l, tx), l.shelves.join(", ")])

  return "\ufeff" + [head, ...rows].map((row) => row.map(cell).join(by)).join("\r\n") + "\r\n"
}

/** What a line asks for, in a few words. */
export function todo(line: Pick<ResultLine, "state" | "hand" | "on_list">, tx: Tx): string {
  if (line.state === "good") return tx("Juste", "Right")
  if (line.hand !== null) return tx("Corrigez votre logiciel", "Correct your software")
  if (line.state === "by_hand") return tx("Comptez à la main", "Count by hand")
  if (line.state === "unseen") return tx("Aucune vue, allez voir", "None seen, go and look")
  if (line.state === "more" && !line.on_list) return tx("Absent de la liste, allez voir", "Not on the list, go and look")
  return tx("Allez voir au rayon", "Look at the shelf")
}
