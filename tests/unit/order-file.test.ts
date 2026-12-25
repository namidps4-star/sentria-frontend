import { describe, expect, it } from "vitest"

import { knownSite, siteFile } from "@/lib/order-file"
import { isComplete, orderBytes, parseFormat, readExample, type Example, type Kind } from "@/lib/order-format"

const day = new Date(2026, 11, 25)
const ubphar = { name: "U.B.PHAR", site: "https://www.ubphar.com/order" }
const latin = (text: string) => Uint8Array.from(text, (l) => l.charCodeAt(0))
const utf8 = (text: string) => new TextEncoder().encode(text)
const read = (bytes: Uint8Array, name = "example.csv") => readExample(bytes, name) as Example
const kinds = (e: Example) => e.format.columns.map((c) => c.kind).join()

/** U.B.PHAR's own examples, as its site gives them. */
const CSV = "Code Article;Code CIP;Nom;Quantité\r\n;8054024;AMOXICILLINE 500MG B/120 GELULES UBIGEN;5000000\r\n;6533424;SAFORELLE SOLUTION LAVANTE 250ML;10\r\n;3189363;ASPEGIC '100' 20 SACHETS NOUR.;100\r\nTRIP001;;TRIPLIXAM 5MG/1.25MG/5MG B/30 COMP PELLICULES;70\r\n"
const TXT = "Code Art\tCode CIP\tNom\tQuantité\r\n\t8054024\tAMOXICILLINE 500MG\t50\r\n\t6533424\tSAFORELLE SOLUTION\t10\r\nTRIP001\t\tTRIPLIXAM 5MG\t70\r\n"

describe("the layout of a site's order file, learnt from its example (F-SITEFILE)", () => {
  it("reads U.B.PHAR's two real examples to the layout that is built in", () => {
    const csv = read(latin(CSV))
    expect(csv.format).toEqual(knownSite(ubphar.site)!.format)
    expect(csv.sample).toEqual(["TRIP001", "8054024", "AMOXICILLINE 500MG B/120 GELULES UBIGEN", "5000000"])
    const txt = read(latin(TXT), "EXEMPLE.TXT")
    expect([kinds(txt), txt.format.sep, txt.format.ext, txt.format.letters]).toEqual(["empty,short,name,qty", "\t", "txt", "latin1"])
  })

  it("reads other layouts: another order, other words, quotes, no titles, a client number", () => {
    const quoted = read(utf8('"Qty","EAN","Product"\n"3","3400935955838","Paracetamol, 500 mg"\n"2","6118000032052","Zinc 20 mg"\n'))
    expect([kinds(quoted), quoted.format.sep, quoted.format.quoted, quoted.format.crlf, quoted.format.letters]).toEqual(["qty,long,name", ",", true, false, "ascii"])
    expect(quoted.sample[2]).toBe("Paracetamol, 500 mg")
    const bare = read(utf8("C0042|3595583|12\nC0042|8054024|5\n"))
    expect([kinds(bare), bare.format.head, bare.format.sep, bare.sample[0]]).toEqual(["empty,short,qty", false, "|", "C0042"])
    const accents = read(utf8("Désignation;Qté;Code barre\nParacétamol 500;4;3400935955838\n"))
    expect([kinds(accents), accents.format.letters]).toEqual(["name,qty,long", "utf8"])
  })

  it("goes by the titles when the example has no line", () => {
    const empty = read(utf8("CIP13;Libelle;Quantite\n"))
    expect(kinds(empty)).toBe("long,name,qty")
    expect(empty.sample).toEqual(["", "", ""])
  })

  it("does not take a price or the site's own reference for a code or for boxes", () => {
    const e = read(utf8("Ref;Produit;Prix;Qte\nA12;Zinc 20 mg;1500;3\nB77;Salts one;900;12\n"))
    expect(kinds(e)).toBe("empty,name,empty,qty")
    expect(isComplete(e.format.columns)).toBe(false)
  })

  it("says what it cannot read", () => {
    expect(readExample(new Uint8Array([0x50, 0x4b, 3, 4]), "a.csv")).toBe("excel")
    expect(readExample(utf8("a;b"), "order.xlsx")).toBe("excel")
    for (const text of ["", "just some words\nand more", "a\0;b"]) expect(readExample(utf8(text), "a.txt")).toBe("columns")
    expect(readExample(new Uint8Array(1_000_001).fill(65), "a.txt")).toBe("big")
  })

  it("keeps a saved layout as it is, and drops a broken one", () => {
    const { format } = read(latin(CSV))
    expect(parseFormat(JSON.parse(JSON.stringify(format)))).toEqual(format)
    const with_ = (kind: Kind, at: number) => ({ ...format, columns: format.columns.map((c, i) => (i === at ? { ...c, kind } : c)) })
    for (const bad of [null, "x", {}, { ...format, sep: "#" }, { ...format, columns: "x" }, with_("empty", 1), with_("empty", 3), with_("qty", 2)]) expect(parseFormat(bad)).toBeNull()
  })
})

describe("the order written that way", () => {
  it("is known for U.B.PHAR by its address, and for no look-alike", () => {
    for (const other of ["https://www.ubipharm.com", "https://ubphar.com.evil.test", "https://notubphar.com", "https://constructor", "nonsense", null]) expect(knownSite(other)).toBeNull()
    expect(siteFile({ name: "GAPOB", site: "https://www.gapob.test" }, [{ product: "A", qty: 1 }], { A: { cip: "8054024" } })).toBeNull()
  })

  it("holds the code, the name and the boxes, as the site's example does", () => {
    const file = siteFile(ubphar, [{ product: "Paracétamol 500 mg", qty: 15 }, { product: "Zinc", qty: 2 }], { "Paracétamol 500 mg": { cip: "3595583" }, Zinc: { cip: "8054024" } }, day)!
    expect(file.name).toBe("sentria-ubphar-2026-12-25.csv")
    expect(file.text).toBe("Code Article;Code CIP;Nom;Quantité\r\n;3595583;Paracétamol 500 mg;15\r\n;8054024;Zinc;2\r\n")
    expect([file.count, file.missing, file.known, file.page]).toEqual([2, [], true, "https://www.ubphar.com/recherche/"])
  })

  it("fills another wholesaler's layout, with the client number on every line", () => {
    const { format, sample } = read(utf8('"Client","Qty","EAN","Product"\n"C-42","3","3400935955838","Paracetamol, 500 mg"\n'))
    const learnt = { ...format, columns: format.columns.map((c, i) => (i === 0 ? { ...c, kind: "same" as const, same: sample[0] } : c)) }
    const file = siteFile({ name: "Dépôt Nord", site: null, file: learnt }, [{ product: "Paracétamol, 1 g", qty: 6 }, { product: "Zinc", qty: 2 }], { "Paracétamol, 1 g": { ean: "3400935955838", cip: "3595583" }, Zinc: { cip: "8054024" } }, day)!
    expect(file.text).toBe('Client,Qty,EAN,Product\n"C-42",6,3400935955838,"Paracetamol 1 g"\n')
    expect([file.name, file.missing, file.known, file.page]).toEqual(["sentria-depot-nord-2026-12-25.csv", ["Zinc"], false, null])
  })

  it("leaves out what has no good code or no boxes, and names it", () => {
    const codes = { A: { cip: null }, C: { cip: "123" }, D: { ean: "3400935955838" }, E: { cip: "8054024" }, F: { cip: "8054024" } }
    const file = siteFile(ubphar, ["A", "B", "C", "D", "E", "F"].map((product) => ({ product, qty: product === "F" ? 0 : 1 })), codes, day)!
    expect([file.count, file.missing]).toEqual([1, ["A", "B", "C", "D", "F"]])
  })

  it("keeps a strange name on one line, and one byte a letter", () => {
    const name = '=HYPERLINK("x");\r\n;8054024;Œil d’ange – 薬;99'
    const file = siteFile(ubphar, [{ product: name, qty: 3 }], { [name]: { cip: "8054024" } }, day)!
    expect(file.text.split("\r\n")).toHaveLength(3)
    expect(file.text.split("\r\n")[1]).toBe(";8054024;HYPERLINK( x ) 8054024 OEil d'ange - 99;3")
    expect(Math.max(...[...file.text].map((l) => l.charCodeAt(0)))).toBeLessThan(256)
    expect([...orderBytes("é", "latin1")]).toEqual([0xe9])
    expect([...orderBytes("é", "utf8-bom")]).toEqual([0xef, 0xbb, 0xbf, 0xc3, 0xa9])
  })
})
