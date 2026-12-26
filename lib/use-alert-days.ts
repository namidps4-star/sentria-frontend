"use client"

import { useEffect, useState } from "react"

import { type DayRow, parseDays } from "@/lib/alert-days"
import { API_BASE, apiFetch } from "@/lib/api"
import { withOurSector } from "@/lib/sector"
import { useSiteVersion } from "@/lib/sites"

const TYPING = 300
/** A slow answer does not hold the graph back: what stands is drawn first, and the past when it comes. */
const SLOW = 10_000

/** The alerts of each past day, for the site on screen. `undefined` while it is first read, null when it could not be read.
 *  Read again when `version` changes (an upload). `zone` is where a day starts: the browser's, unless it is given. */
export function useAlertDays({ days, zone, search = "", version = 0 }: { days: number; zone?: string; search?: string; version?: number }): DayRow[] | null | undefined {
  const site = useSiteVersion()
  const words = search.trim()
  const [held, setHeld] = useState<{ site: string | null; rows: DayRow[] | null }>()

  useEffect(() => {
    let on = true
    const read = async () => {
      let rows: DayRow[] | null = null
      try {
        const asked = new URLSearchParams({ days: String(days), tz: zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone })
        if (words) asked.set("q", words)
        const res = await apiFetch(`${API_BASE}/alerts/days?${asked}`)
        rows = res.ok ? (parseDays(await res.json())?.map(withOurSector) ?? null) : null
      } catch {
        /* Not read: the graph falls back to the alerts that stand. */
      }
      if (on) setHeld({ site, rows })
    }
    // Not at every letter of a search.
    const wait = setTimeout(() => void read(), words ? TYPING : 0)
    const slow = setTimeout(() => setHeld((h) => (h?.site === site ? h : { site, rows: null })), SLOW)
    return () => { on = false; clearTimeout(wait); clearTimeout(slow) }
  }, [days, zone, words, version, site])

  return held && held.site === site ? held.rows : undefined
}
