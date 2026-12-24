import type { Tx } from "@/lib/i18n"
import type { Basket, Marked, OrderCheck, Why } from "@/lib/order-check"

/* Made-up answers of the order check, to try the page on a test link before the API has it or before 14 days of lists.
 * Shown only when asked for, always named as an example, and nothing is sent or saved. */

export type Example = "learning" | "order"

/** A Vercel test link (its address holds a build id or a branch name), or a developer's own machine. Never the app's address:
 *  "dashboard" is as long as a build id, so the project's own address is ruled out by name. */
export const isTestLink = (host: string) => host === "localhost" || /^(?!sentria-(dashboard|frontend)-sentria\.)[a-z0-9-]+-(git-[a-z0-9-]+|[a-z0-9]{9})-sentria\.vercel\.app$/.test(host)

const COVER = 7

export function exampleCheck(kind: Example, tx: Tx, now = new Date()): OrderCheck {
  const common = { list_date: now.toLocaleDateString("sv-SE"), learn_days: 14, cover_days: COVER, at_days: 3 }
  if (kind === "learning") return { ...common, state: "learning", learned_days: 1, can_mark: false }

  /** A product from what it sold each week: the sums follow, so they add up like the API's. */
  const line = (fr: string, en: string, left: number, week: number, last: number, way: Why["way"], out_days = 0) => ({
    product: tx(fr, en), left, per_day: week / 7, lasts_days: Math.round((left / week) * 70) / 10, need: Math.ceil((week / 7) * COVER - 1e-6),
    why: { way, this_week: week, last_week: last, out_days },
  })
  const order = [
    line("Amoxicilline 250 mg", "Amoxicillin 250 mg", 0, 16, 8, "up", 1),
    line("Paracétamol 500 mg", "Paracetamol 500 mg", 6, 21, 20, "same"),
    line("Zinc 20 mg", "Zinc 20 mg", 1, 5, 10, "down"),
    line("Sels de réhydratation", "Rehydration salts", 4, 14, 13, "same"),
    line("Vitamine C 500 mg", "Vitamin C 500 mg", 2, 9, 9, "same"),
  ].map((l) => ({ ...l, order: l.need - l.left }))
  const enough = [line("Sirop pour la toux 125 ml", "Cough syrup 125 ml", 40, 1, 1, "same"), line("Collyre 10 ml", "Eye drops 10 ml", 30, 2, 2, "same")]

  return {
    ...common, state: "ready", learned_days: 14, can_mark: true, order, order_count: order.length, on_way: [], enough, enough_count: enough.length,
    fix: [tx("Bandage 5 cm", "Bandage 5 cm")], fix_count: 1, learning_count: 12, stopped: [tx("Crème solaire", "Sun cream")], stopped_count: 1,
  }
}

/** "I ordered it" on an example: the page moves, nothing leaves the browser. */
export const exampleMark = async (items: Basket): Promise<Marked[]> =>
  items.map((item) => ({ product: item.product, ordered: item.qty, ordered_on: new Date().toLocaleDateString("sv-SE") }))
