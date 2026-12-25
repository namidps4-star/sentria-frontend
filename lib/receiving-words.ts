import type { Tx } from "@/lib/i18n"
import { FLAG_LABEL, type Flag, type Item } from "@/lib/receiving"

/* What is wrong with a row of the receiving check, in words, from the fields the API sent. */

/** The worst problem first. */
export const WORST_FIRST: Flag[] = ["expired", "conflict", "unclear", "nodate"]
export const byWorst = (a: Item, b: Item) => WORST_FIRST.indexOf(a.flag) - WORST_FIRST.indexOf(b.flag) || a.row - b.row

export const flagLabel = (flag: Flag, tx: Tx) => tx(FLAG_LABEL[flag].fr, FLAG_LABEL[flag].en)
export const hasLot = (item: Item) => !!item.batch && item.batch !== "?"

export function shortWhy(item: Item, tx: Tx): string {
  switch (item.flag) {
    case "expired":
      return item.daysExpired !== null ? tx(`Périmé depuis ${item.daysExpired} ${item.daysExpired > 1 ? "jours" : "jour"}`, `Expired ${item.daysExpired} ${item.daysExpired === 1 ? "day" : "days"} ago`) : tx("Périmé", "Expired")
    case "conflict":
      return tx("Deux dates pour un lot", "Two dates for one lot")
    case "unclear":
      return tx("Jour ou mois ?", "Day or month?")
    default:
      if (!hasLot(item) && !item.expiry) return tx("Ni lot ni date", "No lot, no date")
      return hasLot(item) ? tx("Pas de date", "No date") : tx("Pas de numéro de lot", "No lot number")
  }
}
