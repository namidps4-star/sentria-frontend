import { activeSiteId } from "@/lib/active-site"
import { API_BASE, apiFetch } from "@/lib/api"
import type { Tx } from "@/lib/i18n"
import type { Source } from "@/lib/order-sources"

/* The order check (F-ORDERCHECK): how many boxes to order. The API does the sum; the app shows `need`, `left` and `order`
 * as they come, so what is on screen adds up. The speed is only rounded here to be read. SentrIA sends no order. */

/** This week against the week before, as the API reads it from the lists. `way` is null when a week cannot be read. */
export type Why = { way: "up" | "down" | "same" | null; this_week: number | null; last_week: number | null; out_days: number }
export type OrderLine = { product: string; left: number; per_day: number; lasts_days: number; need: number; why?: Why; sources?: Source[] }
/** `cip` (7 digits) and `ean` (the box's long code): each when the stock file gave exactly one. */
export type ToOrder = OrderLine & { order: number; cip?: string | null; ean?: string | null }
/** `wholesaler`: who it was ordered from (`placeKey` of the name), when it was said. */
export type OnWay = OrderLine & { ordered: number; ordered_on: string; wholesaler?: string | null }

type Common = { list_date: string | null; learned_days: number; learn_days: number; cover_days: number; at_days: number; can_mark: boolean; /** False or absent: the API cannot remember which wholesaler had what (migration 041). */ can_source?: boolean }
export type OrderReady = Common & {
  state: "ready"
  order: ToOrder[]
  order_count: number
  on_way: OnWay[]
  enough: OrderLine[]
  enough_count: number
  fix: string[]
  fix_count: number
  learning_count: number
  stopped?: string[]
  stopped_count?: number
}
export type OrderCheck = OrderReady | (Common & { state: "no_list" }) | (Common & { state: "learning" }) | (Common & { state: "stale" })

export async function fetchOrders(): Promise<OrderCheck | "failed"> {
  const site = activeSiteId()
  try {
    const res = await apiFetch(`${API_BASE}/orders/check${site ? `?site_id=${encodeURIComponent(site)}` : ""}`)
    const body = res.ok ? await res.json().catch(() => null) : null
    return body?.state ? (body as OrderCheck) : "failed"
  } catch {
    return "failed"
  }
}

/** What goes in the order: a product and its boxes. */
export type Basket = { product: string; qty: number }[]
export type Marked = { product: string; ordered: number; ordered_on: string }

/** "I ordered it", for the whole order at once: all of it is saved, or none. Zero takes a product back. With `wholesaler`
 *  the API also remembers that these products are found there. */
export async function markOrdered(items: Basket, wholesaler?: string): Promise<Marked[] | null> {
  const site = activeSiteId()
  try {
    const res = await apiFetch(`${API_BASE}/orders/marks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items, ...(wholesaler ? { wholesaler } : {}), ...(site ? { site_id: site } : {}) }),
    })
    const body = res.ok ? await res.json().catch(() => null) : null
    return Array.isArray(body?.items) ? body.items : null
  } catch {
    return null
  }
}

/** One product per line, a tab, the boxes: it reads well in a message and falls into two columns in a spreadsheet. */
export const basketText = (basket: Basket) => basket.map((item) => `${item.product}\t${item.qty}`).join("\n")

/** For Excel. A name that starts like a formula gets a quote in front, so a spreadsheet does not run it. */
export function basketCsv(basket: Basket, tx: Tx): string {
  const cell = (text: string) => `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`
  // French Excel splits on a semicolon.
  const by = tx(";", ",")
  return "\ufeff" + [[tx("Produit", "Medicine"), tx("Boîtes", "Boxes")].join(by), ...basket.map((item) => [cell(item.product), item.qty].join(by))].join("\r\n") + "\r\n"
}

/** After "I ordered it" (or its undo), without reading the whole check again. */
export function moveLine(check: OrderReady, line: OrderLine, mark: Pick<OnWay, "ordered" | "ordered_on" | "wholesaler"> | null): OrderReady {
  const base: OrderLine = { product: line.product, left: line.left, per_day: line.per_day, lasts_days: line.lasts_days, need: line.need, why: line.why, sources: line.sources }
  const order = check.order.filter((l) => l.product !== line.product)
  const on_way = check.on_way.filter((l) => l.product !== line.product)
  const was = check.order.length - order.length

  if (mark) return { ...check, order, order_count: check.order_count - was, on_way: [...on_way, { ...base, ordered: mark.ordered, ordered_on: mark.ordered_on, wholesaler: mark.wholesaler }] }
  return {
    ...check,
    on_way,
    order: [...order, { ...base, order: Math.ceil(line.need - line.left) }].sort((a, b) => a.lasts_days - b.lasts_days || b.per_day - a.per_day),
    order_count: check.order_count - was + 1,
  }
}

/** "3 a day", "about 2 a week". */
export function sells(perDay: number, tx: Tx): string {
  const [amount, fr, en] = perDay >= 1 ? [perDay, "par jour", "a day"] : perDay * 7 >= 1 ? [perDay * 7, "par semaine", "a week"] : [perDay * 30, "par mois", "a month"]
  const shown = Math.max(1, Math.round(amount))
  const about = Math.abs(amount - shown) > 0.05

  return tx(`${about ? "environ " : ""}${shown} ${fr}`, `${about ? "about " : ""}${shown} ${en}`)
}

/** Why the number moved, or null when nothing did. Only what the lists show: SentrIA does not know the cause. */
export function moved(why: Why | undefined, tx: Tx): string | null {
  if (!why || why.this_week === null || why.last_week === null || (why.way !== "up" && why.way !== "down")) return null
  const [now, was] = [Math.round(why.this_week), Math.round(why.last_week)]
  return why.way === "up"
    ? tx(`Se vend plus vite : environ ${now} cette semaine, ${was} la semaine d'avant`, `Sells faster: about ${now} this week, ${was} the week before`)
    : tx(`Se vend moins vite : environ ${now} cette semaine, ${was} la semaine d'avant`, `Sells slower: about ${now} this week, ${was} the week before`)
}

/** What the week says about the number, in the opened row. */
export function reason(line: OrderLine, cover: number, tx: Tx): string {
  const why = line.why
  const parts: string[] = []
  if (moved(why, tx) && why?.last_week != null) {
    const was = Math.ceil((why.last_week / 7) * cover - 1e-6)
    parts.push(
      why.way === "up"
        ? tx(`Il en faut plus que la semaine d'avant : ${line.need} au lieu de ${was}.`, `You need more than the week before: ${line.need}, not ${was}.`)
        : tx(`Il en faut moins que la semaine d'avant : ${line.need} au lieu de ${was}.`, `You need less than the week before: ${line.need}, not ${was}.`)
    )
  } else if (why?.way === "same") parts.push(tx("Les ventes ressemblent à celles de la semaine d'avant.", "Sales are close to the week before."))
  if (why && why.out_days > 0)
    parts.push(tx(`En rupture ${why.out_days} jour${why.out_days > 1 ? "s" : ""} cette semaine : ces jours ne comptent pas.`, `Sold out ${why.out_days} day${why.out_days > 1 ? "s" : ""} this week: those days are not counted.`))
  return parts.join(" ")
}

/** How long the boxes last: "2 days", "9 months". */
export function lasts(line: OrderLine, tx: Tx): string {
  if (line.left <= 0) return tx("Rupture", "Sold out")
  const days = Math.floor(line.lasts_days)
  if (days < 1) return tx("Moins d'un jour", "Less than a day")
  if (days < 60) return tx(`${days} jour${days > 1 ? "s" : ""}`, `${days} day${days > 1 ? "s" : ""}`)
  const months = Math.floor(days / 30)
  return months > 24 ? tx("Plus de 2 ans", "More than 2 years") : tx(`${months} mois`, `${months} months`)
}

export const boxes = (n: number, tx: Tx) => tx(`${n} boîte${n > 1 ? "s" : ""}`, `${n} box${n === 1 ? "" : "es"}`)

/** "6 January": the day the first numbers can come, when a list comes each day. */
export function readyOn(check: Pick<Common, "learned_days" | "learn_days">, tx: Tx, now = new Date()): string {
  const day = new Date(now)
  day.setDate(day.getDate() + Math.max(1, check.learn_days - check.learned_days))
  return dayName(day, tx)
}

export const dayName = (day: Date | string, tx: Tx) =>
  (typeof day === "string" ? new Date(`${day.slice(0, 10)}T12:00:00`) : day).toLocaleDateString(tx("fr-FR", "en-GB"), { day: "numeric", month: "long" })
