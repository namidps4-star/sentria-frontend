/** F-MONEY: the value at risk an alert carries.
 *
 *  The backend stores what built each message as ordered [name, value]
 *  pairs (alerts.params). A money figure is the "value" + "currency" pair
 *  A-VALUE introduced and every sector now shares. "currency" is what
 *  marks it as money: some alerts pass a bare "value" that is a rate
 *  (retail shrinkage, in %), and those must not read as an amount.
 */

export type AlertParams =
  | Array<[string, unknown]>
  | Record<string, unknown>
  | null
  | undefined

export type ValueAtRisk = {
  value: number
  /** The symbol the backend printed, or "" when the currency is unknown. */
  currency: string
  /** True when the amount is an estimate of the sales lost while waiting
   *  for a delivery (a stock-out with nothing left to value), not the
   *  value of stock on the shelf. The backend marks it basis "sales". */
  estimate: boolean
}

export function asRecord(params: AlertParams): Record<string, unknown> | null {
  if (Array.isArray(params)) {
    const out: Record<string, unknown> = {}
    for (const pair of params) {
      if (Array.isArray(pair) && pair.length === 2 && typeof pair[0] === "string") {
        out[pair[0]] = pair[1]
      }
    }
    return out
  }
  if (params && typeof params === "object") return params
  return null
}

export function valueAtRisk(params: AlertParams): ValueAtRisk | null {
  const record = asRecord(params)
  if (!record || !("currency" in record)) return null

  const value = Number(record.value)
  if (!Number.isFinite(value) || value <= 0) return null

  const currency = typeof record.currency === "string" ? record.currency.trim() : ""
  return { value, currency, estimate: record.basis === "sales" }
}

/** What the amount an alert carries measures, read from its key. The
 *  backend sends one "value" for every kind of money, so the words around
 *  it must come from the alert. Each kind names the formula the backend
 *  used (pipeline compute_value: a quantity x a unit cost). The backend
 *  keeps the same list in pipeline/amount_kinds.py, and its
 *  tests/check_amount_kinds.py fails when the two differ. A key not
 *  listed here gets the plain words, never a formula it was not built from. */
export type AmountKind = "stock" | "orders" | "cargo" | "repair" | "order" | "missing" | "batch" | "unit" | "lot" | "other"

const KINDS: Array<[AmountKind, RegExp]> = [
  ["orders", /\.wholesale\.client_(silent|declining)$/],
  ["cargo", /^transport\.(cold_chain|delay)\./],
  ["repair", /^transport\.rental\.damage_reported$/],
  ["missing", /^supplier\.delivery\.short/],
  ["order", /^supplier\.delivery\./],
  ["batch", /^health\.receiving\./],
  ["unit", /^health\.expiry\.(expired|warning)_some$/],
  ["lot", /^agri\.(storage|temp|pickup)\./],
  [
    "stock",
    /^(health|retail|hospital)\.(stock|reorder|expiry|deadstock|critical_supply|slow_mover)\.|^health\.cold_chain\.broken$|^health\.branch\.swap$|^retail\.chain\.(no_sale|no_sale_store|transfer)$|^(wholesaler|agri)\.rebalance\.|^wholesaler\.deadstock\.|^agri\.input\.(reorder|expiry)\.|^lab\.reagent\./,
  ],
]

export function amountKind(alertKey: string | null | undefined): AmountKind {
  const key = alertKey ?? ""

  return KINDS.find(([, pattern]) => pattern.test(key))?.[0] ?? "other"
}

type Words = { fr: string; en: string }

/** The caption beside the amount and the line saying how it was worked out. */
export const AMOUNT_WORDS: Record<AmountKind, { caption: Words; basis: Words }> = {
  stock: {
    caption: { fr: "de stock en jeu", en: "of stock at stake" },
    basis: { fr: "Stock en main × coût unitaire, d'après votre fichier.", en: "Stock on hand × unit cost, from your file." },
  },
  orders: {
    caption: { fr: "de commandes par mois en jeu", en: "of orders a month at stake" },
    basis: { fr: "Ses commandes moyennes sur 30 jours, d'après votre fichier.", en: "Their average orders over 30 days, from your file." },
  },
  cargo: {
    caption: { fr: "de marchandise transportée en jeu", en: "of cargo at stake" },
    basis: { fr: "Quantité transportée × valeur unitaire, d'après votre fichier.", en: "Cargo quantity × unit value, from your file." },
  },
  repair: {
    caption: { fr: "de réparation en jeu", en: "of repairs at stake" },
    basis: { fr: "Coût de réparation estimé, d'après votre fichier.", en: "Estimated repair cost, from your file." },
  },
  order: {
    caption: { fr: "de marchandise commandée en jeu", en: "of goods on order at stake" },
    basis: { fr: "Quantité commandée × coût unitaire, d'après votre fichier.", en: "Quantity ordered × unit cost, from your file." },
  },
  missing: {
    caption: { fr: "de marchandise manquante à la livraison", en: "of goods missing from the delivery" },
    basis: { fr: "Quantité manquante × coût unitaire, d'après votre fichier.", en: "Missing quantity × unit cost, from your file." },
  },
  batch: {
    caption: { fr: "de marchandise de ce lot en jeu", en: "of goods in this batch at stake" },
    basis: { fr: "Quantité du lot × coût unitaire, d'après votre fichier.", en: "Batch quantity × unit cost, from your file." },
  },
  unit: {
    caption: { fr: "de stock en jeu, au minimum", en: "of stock at stake, at least" },
    basis: {
      fr: "Coût d'une unité, d'après votre fichier : il donne la date la plus proche, pas le nombre d'unités concernées.",
      en: "Cost of one unit, from your file: it gives the nearest date, not how many units have it.",
    },
  },
  lot: {
    caption: { fr: "de récolte en jeu", en: "of harvest at stake" },
    basis: { fr: "Quantité du lot × coût unitaire, d'après votre fichier.", en: "Lot quantity × unit cost, from your file." },
  },
  other: {
    caption: { fr: "en jeu", en: "at stake" },
    basis: { fr: "D'après votre fichier.", en: "From your file." },
  },
}

export type LossPerHour = {
  /** What one hour of stop costs: units per hour x value per unit. */
  perHour: number
  units: number
  each: number
  /** "" when the currency is unknown; the amount then stands alone. */
  currency: string
}

/** I-COST: the hourly loss a machine alert carries, from the file's own
 *  `units_per_hour` and `unit_value`. A rate, kept out of `value` so it never
 *  adds into a value-at-risk sum. Null unless the backend sent all three. */
export function lossPerHour(params: AlertParams): LossPerHour | null {
  const record = asRecord(params)
  if (!record) return null

  const perHour = Number(record.loss_per_hour)
  const units = Number(record.units_per_hour)
  const each = Number(record.unit_value)

  if (![perHour, units, each].every((n) => Number.isFinite(n) && n > 0)) return null

  return {
    perHour,
    units,
    each,
    currency: typeof record.currency === "string" ? record.currency.trim() : "",
  }
}
