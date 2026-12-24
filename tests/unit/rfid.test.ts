import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { nextShelf, nextToSend, readKept, resultCsv, todo, writeKept, type Read, type Result } from "@/lib/rfid"
import { cleanTag, tagsFromFile, TagKeys } from "@/lib/tag-reader"

const A = "E28011600000020412A3B4C5"
const B = "E28011600000020412A3B4C6"
const plain = { ctrlKey: false, metaKey: false, altKey: false }
const codeOf = (c: string) => (/\d/.test(c) ? `Digit${c}` : `Key${c}`)
/** What each key of an American keyboard writes on a French (AZERTY) one. */
const FRENCH: Record<string, string> = { 0: "à", 1: "&", 2: "é", 3: '"', 4: "'", 5: "(", 6: "-", 7: "è", 8: "_", 9: "ç", A: "Q", Q: "A" }

let tags: string[], bad: number, keys: TagKeys
beforeEach(() => {
  vi.useFakeTimers()
  tags = []
  bad = 0
  keys = new TagKeys((t) => tags.push(t), () => bad++)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
const type = (text: string, wrote: (c: string) => string = (c) => c) => [...text].map((c) => keys.press({ key: wrote(c), code: codeOf(c), ...plain }))
const enter = () => keys.press({ key: "Enter", code: "Enter", ...plain })

describe("a reader that types", () => {
  it("one number per Enter, in capitals or not", () => {
    type(A); expect(enter()).toBe(true)
    type(B.toLowerCase(), (c) => c); enter()
    expect(tags).toEqual([A, B])
    expect(bad).toBe(0)
  })
  it("reads the right number on a French keyboard", () => {
    type(A, (c) => FRENCH[c] ?? c); enter()
    expect(tags).toEqual([A])
  })
  it("and when the reader itself is set to French", () => {
    for (const c of A) keys.press({ key: c, code: c === "A" ? "KeyQ" : codeOf(c), ...plain })
    enter()
    expect(tags).toEqual([A])
  })
  it("a pause ends a number when the reader presses no Enter", () => {
    type(A); vi.advanceTimersByTime(600)
    expect(tags).toEqual([A])
  })
  it("numbers stuck together are refused, never cut in two by a guess", () => {
    type(A + B); enter()
    expect([tags, bad]).toEqual([[], 1])
  })
  it("a person's own keys still work", () => {
    expect(enter()).toBe(false)
    expect(keys.press({ key: " ", code: "Space", ...plain })).toBe(false)
    expect(keys.press({ key: "ArrowDown", code: "ArrowDown", ...plain })).toBe(false)
    expect(keys.press({ key: "r", code: "KeyR", ...plain, ctrlKey: true })).toBe(false)
    type("abc"); vi.advanceTimersByTime(600)
    expect([tags, bad]).toEqual([[], 0])
  })
  it("a second Enter right after a label presses no button", () => {
    type(A); enter()
    expect(enter()).toBe(true)
    vi.advanceTimersByTime(1000)
    expect(enter()).toBe(false)
  })
})

describe("a reader that gives a file", () => {
  it("one number per line, once each", () => expect(tagsFromFile(`${A}\r\n${B}\r\n${A}\r\n`)).toEqual([A, B]))
  it("reads the EPC column, not the maker's number beside it", () => {
    expect(tagsFromFile(`\ufeffTID;EPC;RSSI\n${"E".repeat(24)};${A};-51\n${"D".repeat(24)};${B};-60\n`)).toEqual([A, B])
    expect(tagsFromFile(`Report,1\n"EPC ID","TID"\n"${A}","${"E".repeat(24)}"\n`)).toEqual([A])
  })
  it("reads numbers written in groups", () => expect(tagsFromFile("E280 1160 0000 0204 12A3 B4C5\n0xE28011600000020412A3B4C6")).toEqual([A, B]))
  it("a stock file or an empty one holds no label", () => {
    expect(tagsFromFile("product,qty\nDoliprane,3\n6118000032052,4")).toEqual([])
    expect(tagsFromFile("")).toEqual([])
  })
})

it("zeros, a cut number and a box code are no label", () => {
  for (const t of ["0".repeat(24), A.slice(1), "6118000032052", `${A}${B}`, ""]) expect(cleanTag(t)).toBeNull()
  expect(cleanTag("a".repeat(32))).toBe("A".repeat(32))
})

describe("what the browser holds", () => {
  it("sends one shelf at a time, 150 at most, and never what the server has", () => {
    const reads = new Map<string, Read>([["t0", { shelf: "A", sent: true }]])
    for (let i = 1; i <= 200; i++) reads.set(`t${i}`, { shelf: i === 3 ? "B" : "A", sent: false })
    const first = nextToSend(reads)!
    expect([first.shelf, first.tags.length, first.tags.includes("t0"), first.tags.includes("t3")]).toEqual(["A", 150, false, false])
    for (const t of first.tags) reads.get(t)!.sent = true
    expect(nextToSend(reads)).toEqual({ shelf: "B", tags: ["t3"] })
    reads.get("t3")!.sent = true
    expect(nextToSend(reads)?.tags.length).toBe(49)
    for (const t of nextToSend(reads)!.tags) reads.get(t)!.sent = true
    expect(nextToSend(reads)).toBeNull()
  })
  it("is found again after a refresh, for the same count only", () => {
    const store = new Map<string, string>()
    vi.stubGlobal("window", { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) } })
    writeKept("c1", { shelf: "Rayon 2", reads: new Map([[A, { shelf: "Rayon 1", sent: false }]]) })
    expect(readKept("c1")?.reads.get(A)).toEqual({ shelf: "Rayon 1", sent: false })
    expect(readKept("c2")).toBeNull()
    store.set("sentria_rfid_c1", "{broken")
    expect(readKept("c1")).toBeNull()
  })
  it("names the next shelf", () => expect(["Rayon 9", "A3", "Frigo"].map(nextShelf)).toEqual(["Rayon 10", "A4", "Frigo"]))
})

it("the file for Excel: French decimals, no formula, no gap claimed where a hand count is needed", () => {
  const line = { listed: 2.5, found: 1, hand: null, gap: -1.5, state: "by_hand" as const, on_list: true, labelled: 1, shelves: ["Rayon 1", "Rayon 2"] }
  const result = { lines: [{ ...line, product: "=cmd()" }, { ...line, product: 'Sirop "B"', state: "less" as const, listed: 4, found: 2, gap: -2 }] } as unknown as Result
  const fr = resultCsv(result, (a) => a).split("\r\n")
  expect(fr[1]).toBe(`"'=cmd()";"2,5";"1";"";"";"Comptez à la main";"Rayon 1, Rayon 2"`)
  expect(fr[2]).toBe(`"Sirop ""B""";"4";"2";"";"-2";"Allez voir au rayon";"Rayon 1, Rayon 2"`)
  expect(todo({ state: "less", hand: 3, on_list: true }, (_, b) => b)).toBe("Correct your software")
})
