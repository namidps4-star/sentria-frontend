import { describe, expect, it } from "vitest"

import {
  type Capability,
  checkPlan,
  combinableWith,
  includesCapability,
  isAllowedCombo,
  isPlanId,
  maxSitesFor,
  monthlyPrice,
} from "@/lib/plans"

// The launch grid (C-PRICE-LAUNCH). Live Stripe carries the same amounts, so a
// change here must also be made in Stripe.
const GRID: [string, number, number][] = [
  ["EUR", 49, 99],
  ["USD", 49, 99],
  ["XOF", 32_000, 65_000],
  ["XAF", 32_000, 65_000],
  ["NGN", 42_000, 87_000],
  ["GHS", 540, 1_100],
  ["KES", 5_400, 11_000],
  ["UGX", 160_000, 325_000],
  ["TZS", 110_000, 215_000],
  ["CDF", 110_000, 215_000],
  ["MAD", 540, 1_100],
  ["GBP", 42, 85],
  ["BRL", 215, 439],
]

describe("monthlyPrice", () => {
  it.each(GRID)("%s: Pro and Business match the launch grid", (currency, pro, business) => {
    expect(monthlyPrice("pro", currency)).toEqual({ amount: pro, currency })
    expect(monthlyPrice("business", currency)).toEqual({ amount: business, currency })
  })

  it("a currency outside the grid is billed in US dollars", () => {
    expect(monthlyPrice("pro", "JPY")).toEqual({ amount: 49, currency: "USD" })
  })

  it("the free plan and Entreprise have no listed price", () => {
    expect(monthlyPrice("decouverte", "EUR")).toBeNull()
    expect(monthlyPrice("entreprise", "EUR")).toBeNull()
  })
})

describe("checkPlan", () => {
  it("one department in one sector fits every plan", () => {
    expect(checkPlan("decouverte", { health: ["pharmacie"] })).toEqual({ ok: true })
  })

  it("two sectors need Entreprise", () => {
    expect(checkPlan("business", { health: ["pharmacie"], logistics: ["chaine-froid"] })).toEqual({ ok: false, code: "plan_sectors", needs: "entreprise" })
  })

  it("two linked departments need Business, not Pro", () => {
    expect(checkPlan("pro", { health: ["pharmacie", "laboratoire"] })).toEqual({ ok: false, code: "plan_departments", needs: "business" })
    expect(checkPlan("business", { health: ["pharmacie", "laboratoire"] })).toEqual({ ok: true })
  })

  it("departments that are not run together need Entreprise", () => {
    expect(checkPlan("business", { agriculture: ["cooperative-agricole", "exploitation-agricole"] })).toEqual({ ok: false, code: "plan_combo", needs: "entreprise" })
    expect(checkPlan("entreprise", { agriculture: ["cooperative-agricole", "exploitation-agricole"], health: ["pharmacie"] })).toEqual({ ok: true })
  })

  it("the same department twice counts once", () => {
    expect(checkPlan("pro", { health: ["pharmacie", "pharmacie"] })).toEqual({ ok: true })
  })
})

describe("department combinations", () => {
  it("knows which departments run together", () => {
    expect(isAllowedCombo("agriculture", ["cooperative-agricole", "silo-stockage"])).toBe(true)
    expect(isAllowedCombo("agriculture", ["cooperative-agricole", "exploitation-agricole"])).toBe(false)
    expect(isAllowedCombo("agriculture", ["exploitation-agricole"])).toBe(true)
  })

  it("offers only the departments that can still be added", () => {
    expect([...combinableWith("agriculture", ["cooperative-agricole"])].sort()).toEqual(["cooperative-agricole", "silo-stockage"])
    expect([...combinableWith("agriculture", ["silo-stockage"])].sort()).toEqual(["cooperative-agricole", "exploitation-agricole", "silo-stockage"])
  })
})

describe("limits and capabilities", () => {
  it("caps sites at 1, 1, 3, then none", () => {
    expect(maxSitesFor("decouverte")).toBe(1)
    expect(maxSitesFor("pro")).toBe(1)
    expect(maxSitesFor("business")).toBe(3)
    expect(maxSitesFor("entreprise")).toBe(Infinity)
  })

  it("a capability belongs to its plan and every plan above", () => {
    const cap = { key: "forecast", tier: "anticipate", plan: "business", live: true, label: { fr: "Prévision", en: "Forecast" } } as unknown as Capability
    expect(includesCapability("pro", cap)).toBe(false)
    expect(includesCapability("business", cap)).toBe(true)
    expect(includesCapability("entreprise", cap)).toBe(true)
  })

  it("recognises only the four plans", () => {
    expect(isPlanId("pro")).toBe(true)
    expect(isPlanId("gold")).toBe(false)
    expect(isPlanId(1)).toBe(false)
  })
})
