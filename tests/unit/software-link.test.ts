import { afterEach, describe, expect, it, vi } from "vitest"

import { OTHER, SOFTWARES, readSoftware, tabOf, wrongRecord } from "@/lib/software-link"

afterEach(() => vi.unstubAllGlobals())

describe("the pharmacy's software", () => {
  it("Meditect opens on its stock list, searched for the product", () => {
    const url = new URL(SOFTWARES.find((s) => s.id === "meditect")!.link("Crème 5 % & Co #1"))
    expect(url.origin + url.pathname).toBe("https://pharmacie.meditect.com/stocks/produits/liste")
    expect([...url.searchParams]).toEqual([["query", "Crème 5 % & Co #1"]])
  })
  it("every address is https, and a product's name never changes where it goes", () => {
    for (const s of SOFTWARES) expect(new URL(s.link("https://x.example/?a=1#b")).origin).toBe(new URL(s.link("a")).origin)
    for (const s of SOFTWARES) expect(s.link("a")).toMatch(/^https:\/\//)
  })
  it("each software has a tab of its own", () => {
    expect(new Set(SOFTWARES.map(tabOf)).size).toBe(SOFTWARES.length)
    for (const s of SOFTWARES) expect(tabOf(s)).not.toMatch(/^_/)
  })
  it("only a software known here is read from the store", () => {
    const store = (value: string | null) => vi.stubGlobal("window", { localStorage: { getItem: () => value } })
    for (const bad of [null, "", "javascript:alert(1)", "https://soft.example", "none"]) { store(bad); expect(readSoftware()).toBeNull() }
    for (const good of [OTHER, "meditect"]) { store(good); expect(readSoftware()).toBe(good) }
  })
})

describe("the alerts it answers", () => {
  it("only the ones that say the figure in the software is wrong", () => {
    expect(wrongRecord("health.stock.negative", [["stock", -2]])).toEqual({ counted: null })
    expect(wrongRecord("health.stock.count_gap", [["stock", 6], ["counted", 4]])).toEqual({ counted: 4 })
    expect(wrongRecord("health.stock.count_gap", { counted: 0 })).toEqual({ counted: 0 })
    expect(wrongRecord("health.stock.count_gap")).toEqual({ counted: undefined })
    for (const key of ["health.stock.critical_low", "health.expiry.expired", null, undefined]) expect(wrongRecord(key, [["counted", 4]])).toBeNull()
  })
})
