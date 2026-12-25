import type { Tx } from "@/lib/i18n"

/* Made-up pharmacies for "buy back and resell" (F-BUYBACK): a wholesaler buys the boxes one pharmacy will not sell before
 * their date, and sells them to one that will. Shown on a test link only, always named as an example: nothing is read,
 * sent or saved. The sums are those of the backend's pipeline/buyback.py. */

/** What the wholesaler pays, asks, and usually earns on new boxes, in percent of the price the first pharmacy paid. */
const BUY = 70
const SELL = 90
const NEW_MARGIN = 10

export type Answer = "yes" | "no" | null
export type Deal = {
  id: string
  product: string
  from: string
  to: string
  qty: number
  /** Months before the date on the box. */
  months: number
  /** What the first pharmacy sells in a month. */
  slow: number
  /** Days the second pharmacy needs to sell its own boxes, then these. */
  sellDays: number
  cost: number
  asked: boolean
  fromSays: Answer
  toSays: Answer
  delivered: boolean
}

export const money = ({ qty, cost }: Pick<Deal, "qty" | "cost">) => {
  const paid = qty * cost
  const get = Math.round((paid * BUY) / 100)
  const pay = Math.round((paid * SELL) / 100)
  return { paid, get, pay, saves: paid - pay, earns: pay - get, newBoxes: Math.round((paid * NEW_MARGIN) / 100) }
}

/** "8 400 F" in French, "8,400 F" in English, never cut in two at the end of a line. */
export const francs = (n: number, tx: Tx) => `${n.toLocaleString(tx("fr-FR", "en-US"))}\u00a0F`

export type Step = "found" | "asked" | "refused" | "ready" | "delivered"
export const stepOf = (d: Deal): Step =>
  d.delivered ? "delivered" : d.fromSays === "no" || d.toSays === "no" ? "refused" : d.fromSays && d.toSays ? "ready" : d.asked ? "asked" : "found"

/** The pharmacy that has to answer now: the one that holds the boxes first, then the one that would buy them. */
export const waitingFor = (d: Deal): "from" | "to" | null => (stepOf(d) !== "asked" ? null : d.fromSays ? "to" : "from")

/** stock and slow: the first pharmacy. held and fast: the second one. What is left on the date is what can move. */
const deal = (id: string, product: string, from: string, to: string, months: number, cost: number, stock: number, slow: number, held: number, fast: number): Deal => {
  const qty = stock - slow * months
  return { id, product, from, to, qty, months, slow, sellDays: Math.round(((held + qty) / fast) * 30), cost, asked: false, fromSays: null, toSays: null, delivered: false }
}

export const exampleDeals = (tx: Tx): Deal[] => {
  const [a, b, c] = ["A", "B", "C"].map((x) => tx(`Pharmacie ${x}`, `Pharmacy ${x}`))
  return [
    deal("omeprazole", tx("Oméprazole 20 mg", "Omeprazole 20 mg"), b, a, 9, 1800, 19, 1, 2, 12),
    deal("paracetamol", tx("Paracétamol 1000 mg", "Paracetamol 1000 mg"), a, b, 8, 1000, 20, 1, 5, 10),
    deal("ibuprofen", tx("Ibuprofène 400 mg", "Ibuprofen 400 mg"), c, b, 10, 900, 20, 1, 3, 15),
    deal("salts", tx("Sels de réhydratation", "Rehydration salts"), a, c, 7, 400, 23, 2, 2, 9),
  ]
}
