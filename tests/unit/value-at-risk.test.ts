import { describe, expect, it } from "vitest"

import { AMOUNT_WORDS, amountKind, asRecord, lossPerHour, valueAtRisk } from "@/lib/value-at-risk"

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
    for (const key of ["health.stock.low", "retail.stock.critical_low", "health.reorder.risk", "health.expiry.warning_value", "retail.deadstock.cash_locked", "hospital.critical_supply.stockout", "health.cold_chain.broken", "agri.input.reorder.urgent", "agri.input.expiry.expired", "health.branch.swap", "retail.chain.transfer", "retail.chain.no_sale_store", "wholesaler.rebalance.suggested", "wholesaler.deadstock.network", "agri.rebalance.suggested", "lab.reagent.expiring"]) {
      expect(amountKind(key)).toBe("stock")
    }
  })

  it("a buyer who went quiet carries a month of orders", () => {
    expect(amountKind("retail.wholesale.client_silent")).toBe("orders")
    expect(amountKind("health.wholesale.client_silent")).toBe("orders")
    expect(amountKind("retail.wholesale.client_declining")).toBe("orders")
  })

  it("each other amount gets the kind its formula measures", () => {
    expect(amountKind("transport.cold_chain.broken")).toBe("cargo")
    expect(amountKind("transport.delay.critical")).toBe("cargo")
    expect(amountKind("transport.rental.damage_reported")).toBe("repair")
    expect(amountKind("health.slow_mover.expiry_risk")).toBe("stock")
    expect(amountKind("retail.slow_mover.expiry_risk")).toBe("stock")
    expect(amountKind("supplier.delivery.late")).toBe("order")
    expect(amountKind("supplier.delivery.very_late")).toBe("order")
    expect(amountKind("supplier.delivery.short")).toBe("missing")
    expect(amountKind("supplier.delivery.short_critical")).toBe("missing")
    expect(amountKind("health.receiving.expired")).toBe("batch")
    expect(amountKind("agri.storage.critical_loss")).toBe("lot")
    expect(amountKind("agri.pickup.delay.warning")).toBe("lot")
    expect(amountKind("agri.temp.too_high")).toBe("lot")
  })

  it("every kind has words in French and English, with no em dash", () => {
    for (const words of Object.values(AMOUNT_WORDS)) {
      for (const text of [words.caption.fr, words.caption.en, words.basis.fr, words.basis.en]) {
        expect(text.length).toBeGreaterThan(0)
        expect(text).not.toMatch(/\u2014/)
      }
    }
  })

  it("anything else, or no key, gets the plain words", () => {
    for (const key of ["industry.failure.imminent", "supplier.price.cheaper_elsewhere", "retail.wholesale.credit_risk", "transport.service.due", "", null, undefined]) {
      expect(amountKind(key)).toBe("other")
    }
  })
})
