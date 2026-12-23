import { describe, expect, it } from "vitest"

import { parseConnection, type Connection } from "@/lib/connections"
import { canRetry, listDay, listState, pickConnector } from "@/lib/live-list"

const NOW = Date.parse("2026-12-23T14:30:00Z")
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString()
const make = (over: object = {}) =>
  parseConnection({ id: "c", kind: "connector", status: "active", computer_name: "PC", last_seen_at: ago(1), last_received_at: ago(120), schedule: {}, ...over }) as Connection
const at = (over: object) => listState(make(over), NOW)

describe("what the pharmacy computer is doing", () => {
  it("has a list and answers", () => expect(at({})).toEqual({ at: "fresh" }))
  it("is paired and has sent nothing", () => expect(at({ last_received_at: null })).toEqual({ at: "waiting" }))
  it("works on a request, even while it is silent", () => {
    expect(at({ schedule: { run_now: ago(1) }, last_seen_at: ago(2) })).toEqual({ at: "working" })
    expect(at({ schedule: { run_now: ago(12) }, last_seen_at: ago(11.5) })).toEqual({ at: "working" })
  })
  it("is done when the list came after the request", () => expect(at({ schedule: { run_now: ago(5) }, last_received_at: ago(1) })).toEqual({ at: "fresh" }))
  it("never picked the request up", () => expect(at({ schedule: { run_now: ago(4) }, last_seen_at: ago(6) })).toEqual({ at: "offline" }))
  it("does not call", () => expect(at({ last_seen_at: ago(11) })).toEqual({ at: "offline" }))
  it("says why a request failed, and only for that request", () => {
    const asked = ago(2)
    expect(at({ schedule: { run_now: asked, run_failed: asked, run_code: "connector_site_unreachable" } })).toEqual({ at: "failed", code: "connector_site_unreachable" })
    expect(at({ schedule: { run_now: asked, run_failed: ago(9), run_code: "connector_site_unreachable" } })).toEqual({ at: "working" })
  })
  it("gives up on a Connector that never answers", () => expect(at({ schedule: { run_now: ago(16) } })).toEqual({ at: "failed", code: "" }))
  it("shows the daily problem, but late is only an old list", () => {
    expect(at({ last_problem: "upload_empty" })).toEqual({ at: "failed", code: "upload_empty" })
    expect(at({ last_problem: "late" })).toEqual({ at: "fresh" })
  })
  it("never types a refused password again", () => {
    expect(canRetry(make(), "connector_login_failed")).toBe(false)
    expect(canRetry(make({ status: "held" }), "feed_columns_held")).toBe(false)
    expect(canRetry(make(), "connector_site_unreachable")).toBe(true)
  })
  it("picks the paired Connector that called last", () => {
    const list = [make({ id: "old", last_seen_at: ago(900) }), make({ id: "new" }), make({ id: "mail", kind: "email" }), make({ id: "code", status: "waiting" })]
    expect(pickConnector(list)?.id).toBe("new")
    expect(pickConnector([make({ kind: "api" })])).toBeNull()
  })
  it("names the day", () => {
    const local = (d: number, h = 14, m = 11) => new Date(2026, 11, d, h, m)
    const now = local(23, 15).getTime()
    const en = (_: string, e: string) => e
    const fr = (f: string) => f
    expect(listDay(local(23).toISOString(), now, en)).toBe("today, 14:11")
    expect(listDay(local(22, 23, 59).toISOString(), now, fr)).toBe("d'hier, 23:59")
    expect(listDay(local(20).toISOString(), now, fr)).toBe("du 20 décembre, 14:11")
  })
})
