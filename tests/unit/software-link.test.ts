import { afterEach, describe, expect, it, vi } from "vitest"

import { NOT_ONLINE, cleanSoftware, linkFor, readSoftware, wrongRecord } from "@/lib/software-link"

const P = "Doliprane 1000 mg"
afterEach(() => vi.unstubAllGlobals())

describe("the address of the pharmacy's software", () => {
  it("a search for the product becomes a search for any product", () => {
    for (const typed of ["https://soft.example/stock?q=Doliprane+1000+mg&session=abc", "https://soft.example/stock?token=1&q=doliprane%201000%20mg#top"]) {
      const kept = cleanSoftware(typed, P)!
      expect(kept).toBe("https://soft.example/stock?q={product}")
      expect(linkFor(kept, "Crème 5 % & $& co")).toBe("https://soft.example/stock?q=Cr%C3%A8me%205%20%25%20%26%20%24%26%20co")
    }
  })
  it("any other address loses its login, its session and one product's own page", () => {
    expect(cleanSoftware("https://me:secret@soft.example/stock/list?session=abc#x", P)).toBe("https://soft.example/stock/list")
    expect(cleanSoftware("https://soft.example/stock/8812/edit", P)).toBe("https://soft.example/stock")
    expect(cleanSoftware("soft.example", P)).toBe("https://soft.example")
    expect(linkFor("https://soft.example/stock", P)).toBe("https://soft.example/stock")
  })
  it("a program on the pharmacy's own network keeps http", () => {
    expect(cleanSoftware("http://192.168.1.10:8080/stock", P)).toBe("http://192.168.1.10:8080/stock")
  })
  it("what is no address is refused", () => {
    for (const typed of ["", "stock", "javascript:alert(1)", "file:///c:/soft.exe", "data:text/html,x", "x".repeat(2001)]) expect(cleanSoftware(typed, P)).toBeNull()
  })
  it("a bad value in the store is never a link", () => {
    const store = (value: string | null) => vi.stubGlobal("window", { localStorage: { getItem: () => value } })
    store("javascript:alert(1)"); expect(readSoftware()).toBeNull()
    store("https://me:secret@soft.example"); expect(readSoftware()).toBeNull()
    store(null); expect(readSoftware()).toBeNull()
    store(NOT_ONLINE); expect(readSoftware()).toBe(NOT_ONLINE)
    store("https://soft.example/stock?q={product}"); expect(readSoftware()).toBe("https://soft.example/stock?q={product}")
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
