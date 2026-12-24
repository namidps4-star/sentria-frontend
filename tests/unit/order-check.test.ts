import { describe, expect, it } from "vitest"

import { basketCsv, basketText, lasts, moved, moveLine, reason, readyOn, sells, type OrderReady } from "@/lib/order-check"

const en = (_fr: string, text: string) => text
const line = (product: string, left: number, per_day: number, need: number) => ({ product, left, per_day, lasts_days: left / per_day, need })
const check = {
  state: "ready", list_date: "2026-12-24", learned_days: 14, learn_days: 14, cover_days: 7, at_days: 3, can_mark: true,
  order: [{ ...line("A", 0, 2, 14), order: 14 }, { ...line("B", 6, 3, 21), order: 15 }], order_count: 5,
  on_way: [], enough: [], enough_count: 0, fix: [], fix_count: 0, learning_count: 0,
} as OrderReady

describe("order check", () => {
  it("says a speed per day, week or month", () => {
    expect(sells(3, en)).toBe("3 a day")
    expect(sells(2.86, en)).toBe("about 3 a day")
    expect(sells(3 / 7, en)).toBe("3 a week")
    expect(sells(0.02, en)).toBe("about 1 a month")
  })
  it("says how long the boxes last", () => {
    expect(lasts(line("A", 0, 2, 14), en)).toBe("Sold out")
    expect(lasts(line("A", 1, 2, 14), en)).toBe("Less than a day")
    expect(lasts(line("A", 3, 2, 14), en)).toBe("1 day")
    expect(lasts(line("A", 40, 1 / 7, 1), en)).toBe("9 months")
  })
  it("moves a line to the ordered ones and back, and the counts follow", () => {
    const sent = moveLine(check, check.order[1], { ordered: 10, ordered_on: "2026-12-24" })
    expect([sent.order.length, sent.order_count, sent.on_way[0].ordered]).toEqual([1, 4, 10])
    const back = moveLine(sent, sent.on_way[0], null)
    expect([back.order.map((l) => l.product).join(), back.order[1].order, back.order_count, back.on_way.length]).toEqual(["A,B", 15, 5, 0])
  })
  it("writes the whole order as a list, and never as a formula", () => {
    const basket = [{ product: 'Gel "A"', qty: 2 }, { product: "=1+1", qty: 3 }]
    expect(basketText(basket)).toBe('Gel "A"\t2\n=1+1\t3')
    expect(basketCsv(basket, en)).toBe('\ufeffMedicine,Boxes\r\n"Gel ""A""",2\r\n"\'=1+1",3\r\n')
    expect(basketCsv(basket, (fr: string) => fr)).toContain("Produit;Boîtes")
  })
  it("says why the number moved, and only what the lists show", () => {
    const why = (way: "up" | "down" | "same" | null, this_week: number | null, last_week: number | null, out_days = 0) => ({ way, this_week, last_week, out_days })
    expect(moved(why("down", 5, 10), en)).toBe("Sells slower: about 5 this week, 10 the week before")
    expect(reason({ ...line("A", 0, 5 / 7, 5), why: why("down", 5, 10) }, 7, en)).toBe("You need less than the week before: 5, not 10.")
    expect(moved(why("same", 5, 6), en)).toBeNull()
    expect(moved(why(null, null, null), en)).toBeNull()
    expect(moved(undefined, en)).toBeNull()
    expect(reason({ ...line("A", 0, 2, 14), why: why(null, null, null, 2) }, 7, en)).toBe("Sold out 2 days this week: those days are not counted.")
  })
  it("names the day the first numbers can come", () => {
    expect(readyOn({ learned_days: 1, learn_days: 14 }, en, new Date("2026-12-24T12:00:00"))).toBe("6 January")
  })
})
