import { activeSiteId } from "@/lib/active-site"
import { API_BASE, apiFetch } from "@/lib/api"

/* Count these 5 (F-COUNT5): the products a pharmacy counts today. The API picks them and compares; it never sends the
 * software's number before the count. `phantom` means the count is lower than what the software says at that moment. */

/** Why a product was missing, as the pharmacy says. */
export const REASONS = ["sold", "loss", "name", "unknown"] as const
export type Reason = (typeof REASONS)[number]

export type CountResult = {
  id: string
  product: string
  status: "good" | "phantom" | "extra"
  software: number
  counted: number
  gap: number
  /** What is missing, at buy price. null when nothing is, or the cost is unknown. */
  value: number | null
  fixed: boolean
  /** null: not answered. Absent before the backend's migration 037: then the app does not ask. */
  reason?: Reason | null
}

/** The count differs from the last list, or that list is old: read the software again first. */
export type CountAsk = { status: "ask"; listed: number; same: boolean; list_date: string }

export type CountItem = { product: string; result: CountResult | null }
export type CountList = { persisted: boolean; list_date: string | null; items: CountItem[]; to_fix: CountResult[]; why?: { reason: Reason; count: number }[] }

type Failed = { ok: false; code: string }

const at = (path: string) => {
  const site = activeSiteId()
  return `${API_BASE}${path}${site ? `?site_id=${encodeURIComponent(site)}` : ""}`
}

/** The list; "none" when this account has no such list; "failed" when the API did not answer. */
export async function fetchCounts(): Promise<CountList | "none" | "failed"> {
  try {
    const res = await apiFetch(at("/stock-counts"))
    if (res.status === 404) return "none"
    if (!res.ok) return "failed"
    const body = await res.json().catch(() => null)
    return body?.persisted === true && Array.isArray(body.items) && Array.isArray(body.to_fix) ? (body as CountList) : "none"
  } catch {
    return "failed"
  }
}

async function send<T>(url: string, body: object): Promise<{ ok: true; body: T } | Failed> {
  try {
    const res = await apiFetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    const answer = await res.json().catch(() => null)
    return res.ok && answer ? { ok: true, body: answer as T } : { ok: false, code: String(answer?.error_code ?? "failed") }
  } catch {
    return { ok: false, code: "failed" }
  }
}

export function sendCount(product: string, counted: number, software?: number) {
  const site = activeSiteId()
  return send<CountResult | CountAsk>(`${API_BASE}/stock-counts`, {
    product, counted, ...(software === undefined ? {} : { software }), ...(site ? { site_id: site } : {}),
  })
}

export const sendFixed = (id: string) => send<CountResult>(at(`/stock-counts/${encodeURIComponent(id)}/fixed`), {})

export const sendReason = (id: string, reason: Reason) => send<CountResult>(at(`/stock-counts/${encodeURIComponent(id)}/reason`), { reason })

/** The digits of what was typed. The software may show less than zero, a count may not. */
export function readTyped(text: string, mayBeNegative = false): string {
  const digits = text.replace(/\D/g, "").slice(0, 5)
  return mayBeNegative && text.trim().startsWith("-") ? `-${digits}` : digits
}

export const isNumber = (typed: string) => /^-?\d+$/.test(typed)

export function totals(items: CountItem[]) {
  const done = items.flatMap((i) => (i.result ? [i.result] : []))
  const good = done.filter((r) => r.status === "good").length
  return { done: done.length, good, wrong: done.length - good, value: done.reduce((sum, r) => sum + (r.value ?? 0), 0) }
}
