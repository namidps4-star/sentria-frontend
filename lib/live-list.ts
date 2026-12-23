import type { Connection } from "@/lib/connections"
import type { Tx } from "@/lib/i18n"

/* "Get new list" on the pharmacy dashboard (F-CONNECT): what the Connector on the pharmacy computer is doing now.
 * Times come from the server, and `now` too: a computer with a wrong clock must not read as "does not answer". */

/** The Connector calls about once a minute, but is silent while it downloads and sends a list. */
export const SILENT_MS = 10 * 60_000
/** A request nobody picked up in this time: the computer is off or has no internet. */
export const PICKUP_MS = 3 * 60_000
/** A request with no list and no answer in this time has failed. */
export const GIVE_UP_MS = 15 * 60_000

export type ListState = { at: "fresh" } | { at: "waiting" } | { at: "working" } | { at: "offline" } | { at: "failed"; code: string }

const time = (iso: string | null | undefined) => Date.parse(iso ?? "") || 0

export function listState(c: Connection, now: number): ListState {
  const asked = time(c.schedule.run_now)
  const got = time(c.last_received_at)
  const seen = time(c.last_seen_at)
  const silent = now - seen > SILENT_MS

  if (asked > got) {
    if (c.schedule.run_failed && c.schedule.run_failed === c.schedule.run_now) return { at: "failed", code: c.schedule.run_code ?? "" }

    const age = now - asked
    if (age < PICKUP_MS || (seen >= asked && age < GIVE_UP_MS)) return { at: "working" }
    if (seen < asked || silent) return { at: "offline" }
    return { at: "failed", code: "" }
  }

  if (silent) return { at: "offline" }
  if (c.status === "held" || (c.last_problem && c.last_problem !== "late")) return { at: "failed", code: c.last_problem }

  return got ? { at: "fresh" } : { at: "waiting" }
}

/** Pressing again cannot help these: each press would type a refused password again, or send the same columns. */
export const canRetry = (c: Connection, code: string) => c.status !== "held" && code !== "connector_login_failed"

/** The Connector of this site that called last. Email and API connections cannot be asked for a list. */
export function pickConnector(list: Connection[]): Connection | null {
  const paired = list.filter((c) => c.kind === "connector" && c.status !== "waiting" && c.computer_name)

  return paired.sort((a, b) => time(b.last_seen_at) - time(a.last_seen_at))[0] ?? null
}

/** "today, 14:11", worded to follow "Stock list from" / "Liste de stock". */
export function listDay(iso: string, now: number, tx: Tx): string {
  const day = new Date(iso)
  const locale = tx("fr-FR", "en-GB")
  const hour = day.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((midnight(new Date(now)) - midnight(day)) / 86_400_000)

  if (days === 0) return tx(`d'aujourd'hui, ${hour}`, `today, ${hour}`)
  if (days === 1) return tx(`d'hier, ${hour}`, `yesterday, ${hour}`)

  const date = day.toLocaleDateString(locale, { day: "numeric", month: "long" })
  return tx(`du ${date}, ${hour}`, `${date}, ${hour}`)
}
