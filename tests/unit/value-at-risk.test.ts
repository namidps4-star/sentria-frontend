import { describe, expect, it } from "vitest"

import { amountKind, asRecord, lossPerHour, valueAtRisk } from "@/lib/value-at-risk"

describe("valueAtRisk", () => {
  it("reads money from the [name, value] pairs", () => {
    expect(valueAtRisk([["value", 1200], ["currency", "€"]])).toEqual({ value: 1200, currency: "€", estimate: false })
  })

  it("does not read a bare value as money (retail shrinkage is a percentage)", () => {
    expect(valueAtRisk([["value", 12]])).toBeNull()
  })

  it("marks a sales estimate", () => {
    expect(valueAtRisk({ value: 300, currency: "$", basis: "sales" })?.estimate).toBe(true)
  })

  it("rejects zero, negative and non-numbers", () => {
    for (const value of [0, -5, "abc", null]) {
      expect(valueAtRisk({ value, currency: "€" })).toBeNull()
    }
  })

  it("keeps a missing currency as an empty symbol, not a guess", () => {
    expect(valueAtRisk({ value: 10, currency: 3 })?.currency).toBe("")
  })

  it("handles no params at all", () => {
    expect(valueAtRisk(undefined)).toBeNull()
    expect(valueAtRisk(null)).toBeNull()
  })
})

describe("lossPerHour", () => {
  it("needs all three figures", () => {
    expect(lossPerHour({ loss_per_hour: 50, units_per_hour: 10, unit_value: 5, currency: "$" })).toEqual({
      perHour: 50,
      units: 10,
      each: 5,
      currency: "$",
    })
    expect(lossPerHour({ loss_per_hour: 50, units_per_hour: 10 })).toBeNull()
  })
})

describe("asRecord", () => {
  it("reads pairs and plain objects, skips malformed pairs, and returns null for nothing", () => {
    expect(asRecord([["a", 1], ["b", 2]])).toEqual({ a: 1, b: 2 })
    expect(asRecord({ a: 1 })).toEqual({ a: 1 })
    expect(asRecord([["a", 1], [3, 4] as unknown as [string, unknown]])).toEqual({ a: 1 })
    expect(asRecord(null)).toBeNull()
  })
})

describe("money and rates stay apart", () => {
  it("trims the currency symbol", () => {
    expect(valueAtRisk({ value: 10, currency: " FCFA " })?.currency).toBe("FCFA")
  })

  it("an hourly loss is a rate: it never reads as a value at risk", () => {
    expect(valueAtRisk({ loss_per_hour: 640, units_per_hour: 8, unit_value: 80, currency: "€" })).toBeNull()
  })
})

describe("amountKind", () => {
  it("stock alerts carry the value of stock on the shelf", () => {
    for (const key of ["health.stock.low", "retail.stock.critical_low", "health.reorder.risk", "health.expiry.warning_value", "retail.deadstock.cash_locked", "hospital.critical_supply.stockout", "health.cold_chain.broken", "agri.storage.critical_loss", "agri.input.reorder.urgent"]) {
      expect(amountKind(key)).toBe("stock")
    }
  })

  it("a buyer who went quiet carries a month of orders", () => {
    expect(amountKind("retail.wholesale.client_silent")).toBe("orders")
    expect(amountKind("health.wholesale.client_silent")).toBe("orders")
    expect(amountKind("retail.wholesale.client_declining")).toBe("orders")
  })

  it("anything else, or no key, gets the plain words", () => {
    for (const key of ["industry.failure.imminent", "transport.cold_chain.broken", "supplier.delivery.late", "supplier.price.cheaper_elsewhere", "retail.wholesale.credit_risk", "", null, undefined]) {
      expect(amountKind(key)).toBe("other")
    }
  })
})
