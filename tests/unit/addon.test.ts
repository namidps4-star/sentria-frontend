import { readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

import { addonUrl, canHaveAddon, isDeafAddress, TEST_HOME } from "@/lib/addon"

describe("addonUrl", () => {
  it("takes a page of the Chrome Web Store only", () => {
    expect(addonUrl(" https://chromewebstore.google.com/detail/sentria/abc ")).toBe("https://chromewebstore.google.com/detail/sentria/abc")
    for (const bad of [undefined, "", "abc", "http://chromewebstore.google.com/detail/x", "https://chromewebstore.google.com.evil.test/x", "javascript:alert(1)"]) expect(addonUrl(bad)).toBeNull()
  })
})

describe("canHaveAddon", () => {
  const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36"
  it("is Chrome or Edge on a computer", () => {
    expect(canHaveAddon(chrome)).toBe(true)
    expect(canHaveAddon(`${chrome} Edg/143.0.0.0`)).toBe(true)
  })
  it("is not a phone, Safari or Firefox", () => {
    expect(canHaveAddon("Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36")).toBe(false)
    expect(canHaveAddon("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0 Mobile/15E148 Safari/604.1")).toBe(false)
    expect(canHaveAddon("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15")).toBe(false)
    expect(canHaveAddon("Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0")).toBe(false)
  })
  it("hears one test address, the one in the add-on, and says so on the others", () => {
    const heard = JSON.parse(readFileSync("chrome-helper/manifest.json", "utf8")).content_scripts[0].matches
    expect(heard).toContain(`https://${TEST_HOME}/*`)
    expect(["sentria-dashboard-xdphrrhej-sentria.vercel.app", TEST_HOME, "localhost", "app.sentriahq.dev"].map(isDeafAddress)).toEqual([true, false, false, false])
  })
})
