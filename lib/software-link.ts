import { useSyncExternalStore } from "react"

import { requestAccountSave } from "@/lib/account"
import { asRecord, type AlertParams } from "@/lib/value-at-risk"

/* The way back to the pharmacy's own software, where a wrong stock figure is corrected (PH-FIX). SentrIA keeps one address
 * for the account and opens it; it never signs in there and never changes a figure. When the address someone pasted came
 * from a search for a product, the next products are searched the same way. */

export const SOFTWARE_KEY = "sentria_software"
/** Kept in place of an address by a pharmacy whose software is a program on the computer. */
export const NOT_ONLINE = "none"
const SLOT = "{product}"
const CHANGED = "sentria-software"

const plain = (text: string) => text.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase()

/** A pasted address, cut to what is safe to keep: no login, no session. The one search word kept is the product's name.
 *  A path is cut at its first number, because that is often one product's own page and the next product is another one. */
export function cleanSoftware(typed: string, product: string): string | null {
  const text = typed.trim()
  if (!text || text.length > 2000) return null
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`)
    if (!/^https?:$/.test(url.protocol) || !/^(localhost|[^.]+(\.[^.]+)+)$/.test(url.hostname)) return null
    const search = [...url.searchParams].find(([, value]) => plain(value) === plain(product))
    if (search) return `${url.protocol}//${url.host}${url.pathname}?${encodeURIComponent(search[0])}=${SLOT}`
    const parts = url.pathname.split("/").filter(Boolean)
    const number = parts.findIndex((part) => /\d/.test(part))
    return [`${url.protocol}//${url.host}`, ...(number < 0 ? parts : parts.slice(0, number))].join("/")
  } catch {
    return null
  }
}

/** The address to open for one product. */
export const linkFor = (software: string, product: string) => software.replace(SLOT, () => encodeURIComponent(product))

/** What is kept: an address, NOT_ONLINE, or null when nobody said yet. Anything else in the store is not a link. */
export function readSoftware(): string | null {
  try {
    const kept = window.localStorage.getItem(SOFTWARE_KEY)
    return kept && (kept === NOT_ONLINE || /^https?:\/\/[^\s@]+$/.test(kept)) ? kept : null
  } catch {
    return null
  }
}

export function writeSoftware(value: string): void {
  try {
    window.localStorage.setItem(SOFTWARE_KEY, value)
    requestAccountSave()
  } catch {
    /* A full or blocked store: the address is asked for again next time. */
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
