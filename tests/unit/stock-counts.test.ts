import { describe, expect, it } from "vitest"

import { isNumber, readTyped, totals, type CountResult } from "@/lib/stock-counts"

const result = (status: CountResult["status"], value: number | null = null): CountResult =>
  ({ id: "x", product: "x", status, software: 4, counted: 2, gap: 2, value, fixed: false })

describe("count these 5", () => {
  it("keeps only whole numbers of a count", () => {
    expect(readTyped("12 bte")).toBe("12")
    expect(readTyped("-3")).toBe("3")
    expect(readTyped("1234567")).toBe("12345")
  })

  it("lets the software show less than zero", () => {
    expect(readTyped("-14", true)).toBe("-14")
    expect(isNumber("-")).toBe(false)
    expect(isNumber("")).toBe(false)
    expect(isNumber("0")).toBe(true)
  })

  it("adds up the day", () => {
    const items = [result("good"), result("phantom", 15772), result("extra"), null].map((r, i) => ({ product: String(i), result: r }))
    expect(totals(items)).toEqual({ done: 3, good: 1, wrong: 2, value: 15772 })
  })
})
