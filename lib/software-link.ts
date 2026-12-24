import { useSyncExternalStore } from "react"

import { requestAccountSave } from "@/lib/account"
import { asRecord, type AlertParams } from "@/lib/value-at-risk"

/* The way back to the pharmacy's own software, where a wrong stock figure is corrected (PH-FIX). The pharmacy says once
 * which software it uses. SentrIA opens it on the product; it never signs in there and never changes a figure. */

export const SOFTWARE_KEY = "sentria_software"
/** A software SentrIA has no address for: the product's name is copied, nothing opens. */
export const OTHER = "other"

export type Software = { id: string; name: string; /** Its stock list, searched for one product. */ link: (product: string) => string }

/** One line per software whose address is known. Meditect's is read from its public web files (gotcha.md, PH-FIX). */
export const SOFTWARES: readonly Software[] = [
  { id: "meditect", name: "Meditect", link: (product) => `https://pharmacie.meditect.com/stocks/produits/liste?query=${encodeURIComponent(product)}` },
]

/** The tab a software opens in: always the same one, because a sign-in can live in one tab only. */
export const tabOf = (software: Software) => `sentria-${software.id}`

const CHANGED = "sentria-software"

/** What the pharmacy said: the id of a software, OTHER, or null when it has not said, or said something unknown here. */
export function readSoftware(): string | null {
  try {
    const kept = window.localStorage.getItem(SOFTWARE_KEY)
    return kept === OTHER || SOFTWARES.some((s) => s.id === kept) ? kept : null
  } catch {
    return null
  }
}

export function writeSoftware(id: string): void {
  try {
    window.localStorage.setItem(SOFTWARE_KEY, id)
    requestAccountSave()
  } catch {
    /* A full or blocked store: it is asked again next time. */
  }
  window.dispatchEvent(new Event(CHANGED))
}

function watch(change: () => void) {
  const events = [CHANGED, "storage"]
  events.forEach((name) => window.addEventListener(name, change))
  return () => events.forEach((name) => window.removeEventListener(name, change))
}

export const useSoftware = () => useSyncExternalStore(watch, readSoftware, () => null)

/** The figure a person counted. Null: nobody counted yet. Undefined: somebody did, and the figure is not at hand (Tracking
 *  gets the alert's sentence, not its numbers). */
export type Counted = number | null | undefined

/** The alerts that say the figure in the software is wrong; null for any other. */
export function wrongRecord(alertKey: string | null | undefined, params?: AlertParams): { counted: Counted } | null {
  if (alertKey === "health.stock.negative") return { counted: null }
  if (alertKey !== "health.stock.count_gap") return null
  const counted = asRecord(params)?.counted
  return { counted: typeof counted === "number" && Number.isFinite(counted) ? counted : undefined }
}
