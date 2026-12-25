import { describe, expect, it } from "vitest"

import { learn, placeKey, places, whereToOrder, type Source } from "@/lib/order-sources"
import { newWholesaler } from "@/lib/wholesalers"

const w = (name: string, site: string | null = null) => ({ ...newWholesaler(), name, site })
const all = places([w("UbiPharm"), w("GAPOB"), w("PromoPharma")])
const no = (wholesaler: string): Source => ({ wholesaler, has: false, on: "2026-12-24" })
const yes = (wholesaler: string): Source => ({ wholesaler, has: true, on: "2026-12-24" })
const at = (...sources: Source[]) => whereToOrder(sources, all)

describe("where to order", () => {
  it("names each wholesaler once, by its site when it has no name, and skips an empty one", () => {
    expect(places([w("  UBIPharm  Benin "), w("UbiPharm Benin"), w("", "https://www.gapob.test"), w("")]).map((p) => p.key)).toEqual(["ubipharm benin", "gapob.test"])
    expect(placeKey(" UBIPharm   Benin")).toBe("ubipharm benin")
  })
  it("starts with the first, then the next one not tried", () => {
    expect([at().at?.name, at().known]).toEqual(["UbiPharm", false])
    expect(at(no("ubipharm")).at?.name).toBe("GAPOB")
    expect(at(no("ubipharm"), no("gapob")).at?.name).toBe("PromoPharma")
  })
  it("goes at once to the one that had it, even with others not tried", () => {
    const where = at(yes("promopharma"))
    expect([where.at?.name, where.known]).toEqual(["PromoPharma", true])
    expect(at(yes("promopharma"), yes("gapob")).at?.name).toBe("GAPOB")
  })
  it("nobody had it: nowhere, and it says who was asked", () => {
    const where = at(no("ubipharm"), no("gapob"), no("promopharma"))
    expect([where.at, where.known, where.notAt.length]).toEqual([null, false, 3])
  })
  it("a wholesaler taken off the list no longer counts", () => {
    expect(at(yes("old one")).at?.name).toBe("UbiPharm")
    expect(at(yes("old one")).known).toBe(false)
  })
  it("a new fact replaces the old one, null forgets it", () => {
    expect(learn([no("gapob")], "gapob", true, "2026-12-25")).toEqual([{ wholesaler: "gapob", has: true, on: "2026-12-25" }])
    expect(learn([no("gapob")], "gapob", null, "2026-12-25")).toEqual([])
    expect(learn(undefined, "gapob", false, "2026-12-25")).toHaveLength(1)
  })
})
