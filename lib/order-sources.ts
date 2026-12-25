import { activeSiteId } from "@/lib/active-site"
import { API_BASE, apiFetch } from "@/lib/api"
import type { OrderFormat } from "@/lib/order-format"
import { siteName, type Wholesaler } from "@/lib/wholesalers"

/* Which wholesaler to order each product from (F-SOURCE). SentrIA does not see a wholesaler's stock: it remembers what the
 * pharmacy said, "ordered there" or "not found there". The API keeps those facts; the pharmacy's own list, in its order,
 * is here. */

/** One fact, as the API sends it. `wholesaler` is `placeKey` of its name. An old "not found" is no longer sent. */
export type Source = { wholesaler: string; has: boolean; on: string }
/** One wholesaler of the pharmacy's list. */
export type Place = { key: string; name: string; site: string | null; /** The layout of its order file. */ file?: OrderFormat | null }
export type Where = {
  /** Where to order it now, or null when none of them had it. */
  at: Place | null
  /** True when the pharmacy ordered it there before. */
  known: boolean
  /** Where it was not found. */
  notAt: Place[]
}

/** The same rule as the API's `wholesaler_key`: small letters, single spaces. */
export const placeKey = (name: string) => name.trim().split(/\s+/).join(" ").toLowerCase()

/** The wholesalers that can be named, each once, in the pharmacy's order. */
export function places(list: Wholesaler[]): Place[] {
  const found: Place[] = []
  for (const w of list) {
    const name = (w.name.trim() || (w.site ? siteName(w.site) : "")).slice(0, 80).trim()
    if (name && !found.some((p) => p.key === placeKey(name))) found.push({ key: placeKey(name), name, site: w.site, file: w.file })
  }
  return found
}

/** The first that had it; else the first where nobody said it was missing. */
export function whereToOrder(sources: Source[] | undefined, all: Place[]): Where {
  const has = (p: Place) => sources?.find((s) => s.wholesaler === p.key)?.has
  const known = all.find((p) => has(p) === true)
  return { at: known ?? all.find((p) => has(p) !== false) ?? null, known: Boolean(known), notAt: all.filter((p) => has(p) === false) }
}

/** The facts of one product after a new one. Null forgets it. */
export function learn(sources: Source[] | undefined, key: string, has: boolean | null, on: string): Source[] {
  const rest = (sources ?? []).filter((s) => s.wholesaler !== key)
  return has === null ? rest : [...rest, { wholesaler: key, has, on }]
}

export type Fact = { product: string; wholesaler: string; has: boolean | null }

/** Saves the facts, all of them or none. */
export async function saveFacts(items: Fact[]): Promise<boolean> {
  const site = activeSiteId()
  try {
    const res = await apiFetch(`${API_BASE}/orders/sources`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items, ...(site ? { site_id: site } : {}) }),
    })
    return res.ok
  } catch {
    return false
  }
}
