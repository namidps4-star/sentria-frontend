import { describe, expect, it } from "vitest"

import { exampleCheck, examplePlaces } from "@/lib/order-example"
import { siteFile } from "@/lib/order-file"
import { isLong } from "@/lib/order-format"
import { readPracticeFile } from "@/lib/practice"

const en = (_fr: string, words: string) => words

describe("the practice wholesaler", () => {
  it("reads the file the example makes for it", () => {
    const check = exampleCheck("order", en)
    if (check.state !== "ready") throw new Error("not ready")
    const [a, b] = examplePlaces(en, "https://x.test")
    expect(a.site).toBe("https://x.test/practice?lang=en")
    expect(b.site).toBeNull()
    const made = siteFile(a, check.order.map((l) => ({ product: l.product, qty: l.order })), Object.fromEntries(check.order.map((l) => [l.product, l])))
    expect(readPracticeFile(made!.text).map((l) => l.qty)).toEqual(check.order.filter((l) => l.ean).map((l) => l.order))
    expect(made!.missing).toEqual(["Rehydration salts"])
    for (const l of check.order) if (l.ean) expect(isLong(l.ean) && l.ean.startsWith("20")).toBe(true)
  })
  it("leaves out what it cannot read", () => {
    expect(readPracticeFile("Code;Nom;Quantite\n2000000010009;Zinc;0\nabc;Zinc;3\n\n2000000010009;Zinc;4\n")).toEqual([{ code: "2000000010009", name: "Zinc", qty: 4 }])
  })
})
