import { describe, expect, it } from "vitest"

import { exampleCheck, isTestLink } from "@/lib/order-example"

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
})
