import type { Tx } from "@/lib/i18n"
import { knownSite } from "@/lib/order-file"
import type { Place, Source } from "@/lib/order-sources"
import type { OrderFormat } from "@/lib/order-format"
import type { Basket, Marked, OrderCheck, Why } from "@/lib/order-check"

/* Made-up answers of the order check, to try the page on a test link before the API has it or before 14 days of lists.
 * Shown only when asked for, always named as an example, and nothing is sent or saved. */

/** `mine`: real products for the pharmacy's own wholesalers, so the wholesaler's site and its cart are real too. */
export type Example = "learning" | "order" | "mine"

/** A Vercel test link (its address holds a build id or a branch name), or a developer's own machine. Never the app's address:
 *  "dashboard" is as long as a build id, so the project's own address is ruled out by name. */
export const isTestLink = (host: string) => host === "localhost" || /^(?!sentria-(dashboard|frontend)-sentria\.)[a-z0-9-]+-(git-[a-z0-9-]+|[a-z0-9]{9})-sentria\.vercel\.app$/.test(host)

const COVER = 7

/** The practice site of wholesaler A (app/practice): made up, on the same test link. */
export const PRACTICE = "/practice"
/** The order file it takes. */
const PRACTICE_FILE: OrderFormat = {
  sep: ";", letters: "utf8", crlf: false, ext: "csv", quoted: false, head: true,
  columns: [{ title: "Code", kind: "long" }, { title: "Nom", kind: "name" }, { title: "Quantite", kind: "qty" }],
}

/** Three wholesalers with no real name. The first has a practice site, to try an order to the end; the others have none. */
export const examplePlaces = (tx: Tx, origin = ""): Place[] =>
  ["A", "B", "C"].map((letter) => {
    const name = tx(`Grossiste ${letter}`, `Wholesaler ${letter}`)
    const practice = letter === "A" && origin !== ""
    return { key: name.toLowerCase(), name, site: practice ? `${origin}${PRACTICE}?lang=${tx("fr", "en")}` : null, file: practice ? PRACTICE_FILE : null }
  })

/** Codes no real medicine has: numbers that start with 20 are free for use inside a shop. One product has none, as in life. */
const CODES = ["2000000010007", "2000000020006", "2000000030005", null, "2000000040004"]

/** Three products and their real 7-digit codes, from the example file U.B.PHAR gives on its own site. */
const REAL: [string, string][] = [["ASPEGIC 100 20 SACHETS NOUR.", "3189363"], ["SAFORELLE SOLUTION LAVANTE 250ML", "6533424"], ["AMOXICILLINE 500MG B/120 GELULES UBIGEN", "8054024"]]

/** `mine` is the pharmacy's own list of wholesalers, for the example of that name. */
export function exampleCheck(kind: Example, tx: Tx, now = new Date(), mine: Place[] = []): OrderCheck {
  const common = { list_date: now.toLocaleDateString("sv-SE"), learn_days: 14, cover_days: COVER, at_days: 3 }
  if (kind === "learning") return { ...common, state: "learning", learned_days: 1, can_mark: false }

  /** A product from what it sold each week: the sums follow, so they add up like the API's. */
  const line = (fr: string, en: string, left: number, week: number, last: number, way: Why["way"], out_days = 0) => ({
    product: tx(fr, en), left, per_day: week / 7, lasts_days: Math.round((left / week) * 70) / 10, need: Math.ceil((week / 7) * COVER - 1e-6),
    why: { way, this_week: week, last_week: last, out_days },
  })
  const seen = (wholesaler: string, has: boolean): Source => ({ wholesaler, has, on: common.list_date })
  if (kind === "mine") {
    // One box each: the cart they land in is a real one. The codes are U.B.PHAR's, so they start there.
    const sources = mine.filter((p) => knownSite(p.site)).map((p) => seen(p.key, true))
    const order = REAL.map(([name, cip]) => ({ ...line(name, name, 0, 1, 1, "same"), order: 1, sources, cip, ean: null }))
    return { ...common, state: "ready", learned_days: 14, can_mark: true, can_source: true, order, order_count: order.length, on_way: [], enough: [], enough_count: 0, fix: [], fix_count: 0, learning_count: 0 }
  }
  const [a, b] = examplePlaces(tx)
  // Zinc was only at B, vitamin C was not at A: the page sends both to B.
  const sources: Source[][] = [[], [], [seen(a.key, false), seen(b.key, true)], [], [seen(a.key, false)]]
  const order = [
    line("Amoxicilline 250 mg", "Amoxicillin 250 mg", 0, 16, 8, "up", 1),
    line("Paracétamol 500 mg", "Paracetamol 500 mg", 6, 21, 20, "same"),
    line("Zinc 20 mg", "Zinc 20 mg", 1, 5, 10, "down"),
    line("Sels de réhydratation", "Rehydration salts", 4, 14, 13, "same"),
    line("Vitamine C 500 mg", "Vitamin C 500 mg", 2, 9, 9, "same"),
  ].map((l, i) => ({ ...l, order: l.need - l.left, sources: sources[i], ean: CODES[i], cip: null }))
  const enough = [line("Sirop pour la toux 125 ml", "Cough syrup 125 ml", 40, 1, 1, "same"), line("Collyre 10 ml", "Eye drops 10 ml", 30, 2, 2, "same")]

  return {
    ...common, state: "ready", learned_days: 14, can_mark: true, can_source: true, order, order_count: order.length, on_way: [], enough, enough_count: enough.length,
    fix: [tx("Bandage 5 cm", "Bandage 5 cm")], fix_count: 1, learning_count: 12, stopped: [tx("Crème solaire", "Sun cream")], stopped_count: 1,
  }
}

/** "I ordered it" on an example: the page moves, nothing leaves the browser. */
export const exampleMark = async (items: Basket): Promise<Marked[]> =>
  items.map((item) => ({ product: item.product, ordered: item.qty, ordered_on: new Date().toLocaleDateString("sv-SE") }))

/** "Not found" on an example: the product moves to the next wholesaler, nothing leaves the browser. */
export const exampleSave = async (): Promise<boolean> => true
