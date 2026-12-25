import { describe, expect, it } from "vitest"

import { fileBytes, siteFile, takesFile } from "@/lib/order-file"

const day = new Date(2026, 11, 25)
const site = "https://www.ubphar.com/order"

describe("the order file of a wholesaler's site (F-SITEFILE)", () => {
  it("is known for U.B.PHAR only, by its address", () => {
    expect(takesFile("https://ubphar.com")).not.toBeNull()
    for (const other of ["https://www.ubipharm.com", "https://ubphar.com.evil.test", "https://notubphar.com", "nonsense", null]) expect(takesFile(other)).toBeNull()
    expect(siteFile("https://www.gapob.test", [{ product: "A", qty: 1 }], { A: "8054024" })).toBeNull()
  })

  it("holds the code, the name and the boxes, as the site's example does", () => {
    const file = siteFile(site, [{ product: "Paracétamol 500 mg", qty: 15 }, { product: "Zinc", qty: 2 }], { "Paracétamol 500 mg": "3595583", Zinc: "8054024" }, day)!
    expect(file.name).toBe("sentria-ubphar-2026-12-25.csv")
    expect(file.text).toBe("Code Article;Code CIP;Nom;Quantité\r\n;3595583;Paracétamol 500 mg;15\r\n;8054024;Zinc;2\r\n")
    expect([file.count, file.boxes, file.missing]).toEqual([2, 17, []])
  })

  it("leaves out what has no good code, and names it", () => {
    const codes = { A: null, C: "123", D: "3400935955838", E: "8054024" }
    const file = siteFile(site, ["A", "B", "C", "D", "E"].map((product) => ({ product, qty: 1 })), codes, day)!
    expect([file.count, file.missing]).toEqual([1, ["A", "B", "C", "D"]])
  })

  it("keeps a strange name on one line, and one byte a letter", () => {
    const name = '=HYPERLINK("x");\r\n;8054024;Œil d’ange – 薬;99'
    const file = siteFile(site, [{ product: name, qty: 3 }], { [name]: "8054024" }, day)!
    expect(file.text.split("\r\n")).toHaveLength(3)
    expect(file.text.split("\r\n")[1]).toBe(";8054024;HYPERLINK( x ) 8054024 OEil d'ange - 99;3")
    expect(Math.max(...[...file.text].map((l) => l.charCodeAt(0)))).toBeLessThan(256)
    expect(fileBytes("é")).toEqual(new Uint8Array([0xe9]))
  })
})
