import { describe, expect, it } from "vitest"

import { exampleDeals, francs, money, stepOf, waitingFor, type Deal } from "@/lib/buyback-example"

const en = (_fr: string, text: string) => text
const deal = (id: string, next: Partial<Deal> = {}): Deal => ({ ...exampleDeals(en).find((d) => d.id === id)!, ...next })

describe("buy back example", () => {
  it("gives the same sums as the backend's check_buyback.py", () => {
    const d = deal("paracetamol")
    expect([d.qty, d.months, d.sellDays]).toEqual([12, 8, 51])
    expect(money(d)).toEqual({ paid: 12000, get: 8400, pay: 10800, saves: 1200, earns: 2400, newBoxes: 1200 })
  })
  it("moves a box early, and only what sells 60 days before the date", () => {
    for (const d of exampleDeals(en)) {
      expect(d.qty).toBeGreaterThan(0)
      expect(d.months).toBeGreaterThanOrEqual(3)
      expect(d.sellDays).toBeLessThanOrEqual(d.months * 30 - 67)
      expect(d.from).not.toBe(d.to)
    }
  })
  it("moves nothing without two yeses", () => {
    expect(stepOf(deal("salts"))).toBe("found")
    expect(waitingFor(deal("salts"))).toBeNull()
    expect(waitingFor(deal("salts", { asked: true }))).toBe("from")
    expect(waitingFor(deal("salts", { asked: true, fromSays: "yes" }))).toBe("to")
    expect(stepOf(deal("salts", { asked: true, fromSays: "no" }))).toBe("refused")
    expect(stepOf(deal("salts", { asked: true, fromSays: "yes", toSays: "no" }))).toBe("refused")
    expect(stepOf(deal("salts", { asked: true, fromSays: "yes", toSays: "yes" }))).toBe("ready")
  })
  it("never cuts an amount from its currency", () => expect(francs(8400, en)).toBe("8,400\u00a0F"))
})
