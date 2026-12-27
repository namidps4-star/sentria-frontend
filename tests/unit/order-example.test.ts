import { describe, expect, it } from "vitest"

import { exampleCheck, isTestLink } from "@/lib/order-example"
import { siteFile } from "@/lib/order-file"
import { isShort } from "@/lib/order-format"
import { whereToOrder } from "@/lib/order-sources"

describe("order example", () => {
  it("is offered on a test link, never on the app's own address", () => {
    for (const host of ["localhost", "sentria-dashboard-k2ovqe0l2-sentria.vercel.app", "sentria-dashboard-git-newfeat-sentria.vercel.app"]) expect(isTestLink(host)).toBe(true)
    for (const host of ["app.sentriahq.dev", "sentria-dashboard.vercel.app", "sentria-dashboard-sentria.vercel.app", "x-k2ovqe0l2-sentria.vercel.app.evil.test"]) expect(isTestLink(host)).toBe(false)
  })
  it("adds up like the real one", () => {
    const check = exampleCheck("order", (_fr, en) => en)
    if (check.state !== "ready") throw new Error("not ready")
    for (const l of check.order) {
      expect(l.need - l.left).toBe(l.order)
      expect(l.lasts_days).toBeLessThanOrEqual(check.at_days)
    }
  })
  it("sends real products to the pharmacy's own wholesaler, one box each", () => {
    const mine = [{ key: "gapob", name: "GAPOB", site: "https://www.gapob.test" }, { key: "u.b.phar", name: "U.B.PHAR", site: "https://www.ubphar.com" }]
    const check = exampleCheck("mine", (_fr, en) => en, new Date(), mine)
    if (check.state !== "ready") throw new Error("not ready")
    for (const l of check.order) {
      expect([l.order, l.need - l.left, isShort(l.cip!)]).toEqual([1, 1, true])
      expect(whereToOrder(l.sources, mine).at?.name).toBe("U.B.PHAR")
    }
    const file = siteFile(mine[1], check.order.map((l) => ({ product: l.product, qty: l.order })), Object.fromEntries(check.order.map((l) => [l.product, l])))
    expect(file!.text.split("\r\n")[1]).toBe(";3189363;ASPEGIC 100 20 SACHETS NOUR.;1")
  })
})
