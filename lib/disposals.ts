import { API_BASE, apiFetch } from "@/lib/api"
import { localized, type Localized } from "@/lib/i18n"

/* The disposal log of a veterinary outlet (H-VET step 2): each time stock is
 * thrown away, how it was disposed of and what it cost. The API holds it
 * (GET/POST/DELETE /disposals); an employee sees their own site's entries. */

export const DISPOSAL_METHODS = ["pit", "burn", "return", "donation", "other"] as const
export type DisposalMethod = (typeof DISPOSAL_METHODS)[number]

/* A farm uses the same log for crops lost in store (F-AGRIN-5): why, when it
 * was harvested and which store. The API works out keeps_until from the
 * crop's storage days and refuses a crop it has no profile for. */
export const CROP_REASONS = ["rot", "pests", "weather", "theft", "other"] as const
export type CropReason = (typeof CROP_REASONS)[number]

/** The activities that log crop losses on this log. */
export const CROP_LOSS_ACTIVITIES = ["exploitation-agricole", "cooperative-agricole", "silo-stockage"]

/** The crops the API has a storage profile for, by its key. */
export const CROP_NAMES: Record<string, Localized> = {
  maize: localized("Maïs", "Maize"),
  rice: localized("Riz", "Rice"),
  sorghum: localized("Sorgho", "Sorghum"),
  cowpea: localized("Niébé", "Cowpea"),
  groundnut: localized("Arachide", "Groundnuts"),
  cocoa: localized("Cacao", "Cocoa"),
  yam: localized("Igname", "Yam"),
  onion: localized("Oignon", "Onions"),
  tomato: localized("Tomate", "Tomatoes"),
  cassava: localized("Manioc", "Cassava"),
  cashew: localized("Noix de cajou brute", "Raw cashew"),
}

/** The day a crop harvested on `harvested` keeps until, as YYYY-MM-DD. */
export function keepsUntil(harvested: string, days: number): string {
  const [y, m, d] = harvested.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** A crop loss against the date it should have kept until (API codes). */
export type CropTiming = { timing: "early" | "near_limit" | "late"; days: number }

/** A reason that came back in one store or on one crop. */
export type CropRepeat = { kind: "store" | "crop"; store?: string; crop?: string; reason: CropReason; count: number; value: number; days: number }

export type Disposal = {
  id: string
  product: string
  batch: string
  qty: number
  value: number
  currency: string
  method: DisposalMethod
  disposed_on: string
  note: string
  reason?: CropReason | ""
  harvested_on?: string | null
  keeps_until?: string | null
  store?: string
}

export type DisposalSummary = {
  count: number
  total_value: number
  last_30_days_value: number
  /** Percent of the loss thrown in pits, by value when any was written down. */
  pit_share: number
  by_method: Record<string, { count: number; value: number; qty: number }>
  by_reason?: Record<string, { count: number; value: number }>
}

export type DisposalLog = {
  disposals: Disposal[]
  summary: DisposalSummary
  persisted: boolean
  crops?: { crop: string; max_days: number }[]
  diagnosis?: { entries: Record<string, CropTiming>; repeats: CropRepeat[] }
}

export type DisposalDraft = {
  product: string
  batch: string
  qty: string
  value: string
  method: DisposalMethod
  disposed_on: string
  currency: string
  /** Set for a crop loss only. */
  crop?: { reason: CropReason; harvested_on: string; store: string }
}

export async function fetchDisposals(): Promise<DisposalLog | null> {
  try {
    const res = await apiFetch(`${API_BASE}/disposals`)
    const body = await res.json().catch(() => null)

    if (!res.ok || !body || !Array.isArray(body.disposals)) return null

    return body as DisposalLog
  } catch {
    return null
  }
}

export async function saveDisposal(draft: DisposalDraft): Promise<{ ok: true } | { ok: false; code: string }> {
  try {
    const res = await apiFetch(`${API_BASE}/disposals`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        product: draft.product,
        batch: draft.batch,
        qty: draft.qty === "" ? 0 : Number(draft.qty),
        value: draft.value === "" ? 0 : Number(draft.value),
        method: draft.method,
        disposed_on: draft.disposed_on,
        currency: draft.currency,
        ...(draft.crop ?? {}),
      }),
    })
    const body = await res.json().catch(() => null)

    return res.ok ? { ok: true } : { ok: false, code: String(body?.error_code ?? body?.detail?.error_code ?? "failed") }
  } catch {
    return { ok: false, code: "failed" }
  }
}

export async function removeDisposal(id: string): Promise<boolean> {
  try {
    const res = await apiFetch(`${API_BASE}/disposals/${encodeURIComponent(id)}`, { method: "DELETE" })

    return res.ok
  } catch {
    return false
  }
}
