import { alertKey } from "@/lib/alert-count"
import { type Bucketed, type ChartAlert, type ChartMetric, dayStarts, type SeriesData, seriesKeyOf, type ValueMetric } from "@/lib/chart-series"
import { valueAtRisk } from "@/lib/value-at-risk"

/* The past, day by day (ALERT-DAYS). A new stock list ends the alerts of the one before, and `/alerts` only sends those that
 * stand: a graph drawn from it loses yesterday. `GET /alerts/days` counts the ended ones too. No React here. */

/** Alerts of one day that share a sector, an activity, a check and a severity. An alert raised twice in a day counts once. */
export type DayRow = {
  /** YYYY-MM-DD, in the time zone that was asked for. */
  day: string
  sector: string | null
  business_type: string | null
  alert_key: string | null
  severity: string
  count: number
  /** How many of them did not come back later in the same seven days, counted back from today. Added over a week, each alert
   *  counts once; `count` has it once a day. */
  week: number
  /** The money at stake, when the alerts carry it. */
  value: number | null
  currency: string | null
  estimate: boolean
}

const two = (n: number) => String(n).padStart(2, "0")
const localDay = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`

/** What names a date's day (YYYY-MM-DD) in `zone`: the browser's own unless one is given. */
export function dayNamer(zone?: string): (date: Date) => string {
  if (!zone) return localDay
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" })
    return (date) => parts.format(date)
  } catch {
    return localDay
  }
}

/** The last `days` days in `zone`, oldest first, ending today. */
export function lastDays(days: number, zone?: string, now = new Date()): string[] {
  const today = new Date(`${dayNamer(zone)(now)}T12:00:00Z`)
  return Array.from({ length: days }, (_, i) => new Date(today.getTime() - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10))
}

/** The answer of the API, or null when it holds no count: the past is then unknown, not empty. */
export function parseDays(body: unknown): DayRow[] | null {
  const read = body as { persisted?: unknown; days?: unknown } | null
  if (!read || read.persisted !== true || !Array.isArray(read.days)) return null
  const text = (v: unknown) => (typeof v === "string" ? v : null)
  return read.days.flatMap((r): DayRow[] => {
    const count = Number(r?.count)
    if (!/^\d{4}-\d\d-\d\d$/.test(String(r?.day)) || !Number.isInteger(count) || count < 1) return []
    const value = r.value === null || r.value === undefined ? NaN : Number(r.value)
    return [{
      day: r.day, sector: text(r.sector), business_type: text(r.business_type), alert_key: text(r.alert_key), severity: text(r.severity) ?? "WARNING",
      count, week: Number.isInteger(r.week) ? r.week : count, value: value > 0 ? value : null, currency: text(r.currency), estimate: r.estimate === true,
    }]
  })
}

/** The same rows from the alerts that stand, for when the past could not be read. The newest of a day wins. */
export function dayRowsOf(alerts: (ChartAlert & { business_type?: string | null })[], zone?: string, now = new Date()): DayRow[] {
  const dayOf = dayNamer(zone)
  const held = new Map<string, { time: number; who: string; row: DayRow }>()
  for (const alert of alerts) {
    const date = new Date(alert.date)
    const time = date.getTime()
    if (Number.isNaN(time)) continue
    const day = dayOf(date)
    const who = `${seriesKeyOf(alert)}|${alertKey({ equipment: alert.equipment ?? "", alert_key: alert.alert_key })}`
    const key = `${day}|${who}`
    if ((held.get(key)?.time ?? -Infinity) >= time) continue
    const risk = valueAtRisk(alert.params)
    held.set(key, { time, who, row: {
      day, sector: alert.sector ?? null, business_type: alert.business_type ?? null, alert_key: alert.alert_key ?? null, severity: alert.severity ?? "WARNING",
      count: 1, week: 0, value: risk?.value ?? null, currency: risk?.currency ?? null, estimate: risk?.estimate ?? false,
    } })
  }
  const today = Date.parse(dayOf(now))
  const seen = new Set<string>()
  for (const { who, row } of [...held.values()].sort((a, b) => b.row.day.localeCompare(a.row.day))) {
    const key = `${Math.floor((today - Date.parse(row.day)) / (7 * 86_400_000))}|${who}`
    if (!seen.has(key)) row.week = 1
    seen.add(key)
  }
  return [...held.values()].map((h) => h.row)
}

/** One series per requested key, one value per day. "count" is alerts per day; "value" is the value at risk per day, which
 *  means nothing across currencies: see `valueMetric`. */
export function bucketDays(rows: DayRow[], opts: { keys: string[]; days: number; metric: ChartMetric; now?: Date }): Bucketed {
  const days = dayStarts(opts.days, opts.now)
  const at = new Map(days.map((day, i) => [localDay(day), i]))
  const series = new Map<string, SeriesData>(opts.keys.map((key) => [key, { key, values: Array(opts.days).fill(0), total: 0, approx: false }]))
  for (const row of rows) {
    const one = series.get(seriesKeyOf(row))
    const i = at.get(row.day)
    const amount = opts.metric === "value" ? row.value : row.count
    if (!one || i === undefined || amount === null) continue
    one.values[i] += amount
    one.total += amount
    if (opts.metric === "value" && row.estimate) one.approx = true
  }
  return { days, series: opts.keys.map((key) => series.get(key)!) }
}

/** Alerts per day of the rows that match, oldest first, ending today in `zone`. */
export function daySeries(rows: DayRow[], days: number, match: (row: DayRow) => boolean = () => true, zone?: string, now?: Date): number[] {
  const at = new Map(lastDays(days, zone, now).map((day, i) => [day, i]))
  const out = Array<number>(days).fill(0)
  for (const row of rows) {
    const i = at.get(row.day)
    if (i !== undefined && match(row)) out[i] += row.count
  }
  return out
}

/** Different alerts in the seven days that ended `back` weeks ago (0: this week), of the rows that match. */
export function weekTotal(rows: DayRow[], back: number, match: (row: DayRow) => boolean = () => true, zone?: string, now?: Date): number {
  const days = new Set(lastDays((back + 1) * 7, zone, now).slice(0, 7))
  return rows.reduce((sum, row) => (days.has(row.day) && match(row) ? sum + row.week : sum), 0)
}

/** Whether the value-at-risk metric can be drawn on one axis: some alerts carry a money value, all in one currency. */
export function valueMetric(rows: Pick<DayRow, "value" | "currency">[]): ValueMetric {
  const symbols = new Set(rows.filter((r) => r.value !== null).map((r) => r.currency ?? ""))
  if (symbols.size === 0) return { available: false, reason: "none" }
  if (symbols.size > 1) return { available: false, reason: "mixed" }
  return { available: true, symbol: [...symbols][0] }
}
