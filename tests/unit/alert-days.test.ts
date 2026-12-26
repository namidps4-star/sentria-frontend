import { describe, expect, it } from "vitest"

import { bucketDays, dayRowsOf, daySeries, lastDays, parseDays, valueMetric, weekTotal, type DayRow } from "@/lib/alert-days"
import { buildReport } from "@/lib/report"

const now = new Date(2026, 11, 26, 9, 0)
const row = (day: string, count: number, more: Partial<DayRow> = {}): DayRow => ({
  day, sector: "health", business_type: "pharmacie", alert_key: "health.stock.low", severity: "WARNING", count, week: count, value: null, currency: null, estimate: false, ...more,
})
const alert = (equipment: string, date: string, more = {}) => ({ equipment, date, severity: "WARNING", sector: "health", alert_key: "health.stock.low", message: "m", ...more })

describe("the past, from the server", () => {
  const days = [row("2026-12-24", 40), row("2026-12-25", 12), row("2026-12-25", 3, { severity: "CRITICAL" }), row("2026-12-26", 9)]

  it("keeps yesterday's bar beside today's", () => {
    const [health] = bucketDays(days, { keys: ["health"], days: 7, metric: "count", now }).series

    expect(health.values).toEqual([0, 0, 0, 0, 40, 15, 9])
    expect(health.total).toBe(64)
  })

  it("the tiles count only what matches", () => {
    expect(daySeries(days, 3, (r) => r.severity === "CRITICAL", undefined, now)).toEqual([0, 3, 0])
  })

  it("leaves out other sectors and days outside the window", () => {
    const more = [...days, row("2026-12-26", 5, { sector: "commerce" }), row("2026-12-19", 7), row("2026-12-27", 7)]

    expect(bucketDays(more, { keys: ["health"], days: 7, metric: "count", now }).series[0].total).toBe(64)
  })

  it("adds money, and says when part of it is an estimate", () => {
    const money = [row("2026-12-26", 2, { value: 1500, currency: "FCFA" }), row("2026-12-26", 1, { value: 70, currency: "FCFA", estimate: true }), row("2026-12-26", 4)]
    const [health] = bucketDays(money, { keys: ["health"], days: 1, metric: "value", now }).series

    expect([health.values, health.approx]).toEqual([[1570], true])
    expect(valueMetric(money)).toEqual({ available: true, symbol: "FCFA" })
    expect(valueMetric([...money, row("2026-12-26", 1, { value: 1, currency: "€" })])).toEqual({ available: false, reason: "mixed" })
  })
})

describe("parseDays", () => {
  it("not counted is unknown, never an empty past", () => {
    for (const body of [null, [], {}, "x", { persisted: false, days: [] }, { persisted: true }]) expect(parseDays(body)).toBeNull()
    expect(parseDays({ persisted: true, days: [] })).toEqual([])
  })

  it("drops a broken row and keeps the rest", () => {
    const good = { day: "2026-12-25", sector: "health", business_type: null, alert_key: "k", severity: "CRITICAL", count: 2, week: 1, value: "12.5", currency: "FCFA", estimate: false }

    expect(parseDays({ persisted: true, days: [good, null, { ...good, day: "yesterday" }, { ...good, count: 0 }, { ...good, count: "x" }] })).toEqual([{ ...good, value: 12.5 }])
  })
})

describe("the alerts that stand, when the past could not be read", () => {
  it("counts an alert raised twice in a day once, as it ended", () => {
    const rows = dayRowsOf([alert("A", "2026-12-26T08:00:00", { severity: "CRITICAL" }), alert("A", "2026-12-26T07:00:00"), alert("B", "2026-12-26T07:00:00"), alert("A", "2026-12-25T07:00:00"), alert("C", "never")])

    expect(daySeries(rows, 2, undefined, undefined, now)).toEqual([1, 2])
    expect(daySeries(rows, 2, (r) => r.severity === "CRITICAL", undefined, now)).toEqual([0, 1])
  })

  it("a day is the day of the zone asked for", () => {
    const late = [alert("A", "2026-12-25T23:30:00Z")]

    expect(dayRowsOf(late, "Africa/Porto-Novo")[0].day).toBe("2026-12-26")
    expect(dayRowsOf(late, "America/New_York")[0].day).toBe("2026-12-25")
    expect(lastDays(2, "Africa/Porto-Novo", new Date("2026-12-25T23:30:00Z"))).toEqual(["2026-12-25", "2026-12-26"])
  })
})

describe("the report", () => {
  const en = (_: string, text: string) => text
  const ago = (n: number) => lastDays(n + 1, "Africa/Abidjan")[0]
  const today = [alert("A", new Date().toISOString())]

  it("its curve and its change against last week hold the days whose alerts are over", () => {
    const past = [row(ago(0), 1), row(ago(1), 20, { week: 19 }), row(ago(8), 50)]
    const built = buildReport(today, "", "gmt", en, past)
    const [key] = built.monitoring

    expect(built.trends[key]!.map((p) => p.value).slice(-2)).toEqual([20, 1])
    expect(built.kpis[key]!.delta).toBe(20 - 50)
    expect(built.kpis[key]!.week).toBe(20)
    expect(built.kpis[key]!.value).toBe("1")
  })

  it("an alert that comes back every day counts once a week", () => {
    const daily = dayRowsOf(Array.from({ length: 10 }, (_, n) => alert("A", `${lastDays(10)[n]}T00:00:01`)))

    expect([weekTotal(daily, 0), weekTotal(daily, 1), daySeries(daily, 10).length]).toEqual([1, 1, 10])
  })

  it("without the past it counts what stands", () => {
    const built = buildReport(today, "", "gmt", en)

    expect(built.trends[built.monitoring[0]]!.map((p) => p.value)).toEqual([0, 0, 0, 0, 0, 0, 1])
  })
})
