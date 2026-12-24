import { describe, expect, it, vi, afterEach } from "vitest"

import { makeWatch } from "@/lib/box-watch"
import { cleanCode, monthEnd, readBox, typeMonth } from "@/lib/gs1"
import { mergeLines, scanFile, sendLines, type PhoneLine } from "@/lib/scan"

const GS = "\u001d"
const SYRUP = "6118000032052" // a real box
const SQUARE = `0103400936000001${"17280229"}10L42B${GS}21ABC123`

describe("readBox", () => {
  it("reads the lot and the date from the square code, in any order", () => {
    expect(readBox(SQUARE)).toEqual({ code: "3400936000001", batch: "L42B", expiry: "2028-02-29" })
    expect(readBox(`]d2${GS}10L42B${GS}172802290103400936000001`)).toEqual({ code: "3400936000001", batch: "L42B", expiry: "2028-02-29" })
  })
  it("day 00 is the last day of the month, a date that does not exist is no date", () => {
    expect(readBox("010340093600000117280200")?.expiry).toBe("2028-02-29")
    expect(readBox("010340093600000117281300")?.expiry).toBeNull()
    expect(readBox("010340093600000117280231")?.expiry).toBeNull()
  })
  it("the long barcode is a product and nothing else, the same one as in the square", () => {
    expect(readBox(SYRUP)).toEqual({ code: SYRUP, batch: null, expiry: null })
    expect(cleanCode(`0${SYRUP}`)).toBe(SYRUP)
  })
  it("anything else is not a box", () => {
    for (const t of ["https://example.com", "6118000032053", "", "10L42", "0106118000032053", "01"]) expect(readBox(t)).toBeNull()
  })
  it("a lot is kept as printed", () => {
    expect(readBox("010340093600000110" + "0123")?.batch).toBe("0123")
  })
})

describe("the date typed from the box", () => {
  it("is a month, good until its last day", () => {
    expect(typeMonth("112027")).toBe("11/2027")
    expect(monthEnd("11/2027")).toBe("2027-11-30")
    expect(monthEnd("13/2027")).toBeNull()
    expect(monthEnd("1/27")).toBeNull()
  })
})

describe("which box the camera is on", () => {
  const bar = { text: SYRUP, square: false }
  const square = { text: `010${SYRUP}10L1`, square: true }

  it("takes a square at once, and a long barcode only after two reads and a moment", () => {
    expect(makeWatch().look([bar, square], 0)).toMatchObject({ kind: "box", square: true, box: { batch: "L1" } })
    const w = makeWatch()
    expect(w.look([bar], 0)).toBeNull()
    expect(w.look([bar], 100)).toBeNull()
    expect(w.look([bar], 800)).toMatchObject({ kind: "box", square: false })
  })
  it("ignores a handled box until it has left the picture", () => {
    const w = makeWatch()
    w.handled(SYRUP, 0)
    expect(w.look([square], 500)).toBeNull()
    expect(w.look([square], 1500)).toBeNull()
    expect(w.look([], 2000)).toBeNull()
    expect(w.look([], 2800)).toBeNull()
    expect(w.look([square], 2900)).toMatchObject({ kind: "box" })
  })
  it("says when a code is not a product", () => {
    const w = makeWatch()
    const seen = Array.from({ length: 6 }, (_, i) => w.look([{ text: "https://x.test", square: true }], i))
    expect(seen.at(-1)).toEqual({ kind: "other" })
    expect(seen.slice(0, 5).every((s) => s === null)).toBe(true)
  })
})

const line = (over: Partial<PhoneLine>): PhoneLine => ({ line_key: "line-0001", code: SYRUP, product: null, batch: "L1", expiry: "2028-02-29", quantity: 2, sent: false, mine: true, ...over })

describe("the phone's list", () => {
  afterEach(() => vi.unstubAllGlobals())
  const answer = (body: object, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }))

  it("shows another phone's lines without taking them over", () => {
    expect(mergeLines([line({})], [{ ...line({}), quantity: 9 }, { ...line({}), line_key: "line-0002" }]).map((l) => [l.line_key, l.quantity, l.mine])).toEqual([["line-0001", 2, true], ["line-0002", 2, false]])
  })
  it("a box added while sending is still to send, a removed line goes once the server knows", async () => {
    vi.stubGlobal("fetch", answer({ products: { [SYRUP]: "Sirop" } }))
    const before = [line({}), line({ line_key: "line-0002", quantity: 0 })]
    const sent = await sendLines("t", before)
    if (!sent.ok) throw new Error("refused")
    expect(sent.apply([line({ quantity: 3 }), before[1]])).toMatchObject([{ quantity: 3, sent: false, product: "Sirop" }])
    expect(sent.apply(before)).toMatchObject([{ quantity: 2, sent: true }])
  })
  it("keeps everything when there is no network", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline") }))
    expect(await sendLines("t", [line({})])).toEqual({ ok: false, code: "network" })
  })
  it("sends the key in a header, never in the address", async () => {
    const call = answer({ products: {} })
    vi.stubGlobal("fetch", call)
    await sendLines("secret-key", [line({})])
    const [url, init] = call.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).not.toContain("secret-key")
    expect((init.headers as Record<string, string>)["X-Scan-Token"]).toBe("secret-key")
  })
})

describe("scanFile", () => {
  it("writes the file the receiving check reads, unnamed boxes by their code", async () => {
    const text = await scanFile({ id: "x", status: "closed", created_at: "2026-12-24T10:00:00Z", lines: [line({ product: 'A "b", c' }), line({ batch: null, expiry: null })] }).text()
    expect(text.split("\r\n")).toEqual(["product_name,batch_number,expiry_date,quantity", '"A ""b"", c","L1","2028-02-29","2"', `"Code ${SYRUP}","","","2"`, ""])
  })
})
