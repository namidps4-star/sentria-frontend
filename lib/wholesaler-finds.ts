import { activeSiteId } from "@/lib/active-site"
import { API_BASE, apiFetch } from "@/lib/api"

/* What the pharmacy found at each wholesaler, or did not (F-SOURCE). It is what the pharmacy said, never the wholesaler's
 * stock. */

export type Find = { product: string; has: boolean; on: string }
/** `found` counts every product found there; `items` holds the newest ones, not found included. */
export type Finds = Record<string, { found: number; items: Find[] }>

/** By `placeKey` of the wholesaler. Null when it could not be read: a number is then not shown, never a zero. */
export async function fetchFinds(): Promise<Finds | null> {
  const site = activeSiteId()
  try {
    const res = await apiFetch(`${API_BASE}/orders/sources${site ? `?site_id=${encodeURIComponent(site)}` : ""}`)
    const body = res.ok ? ((await res.json()) as { persisted?: unknown; wholesalers?: unknown }) : null
    return body?.persisted === true && body.wholesalers && typeof body.wholesalers === "object" ? (body.wholesalers as Finds) : null
  } catch {
    return null
  }
}
