import { describe, expect, it } from "vitest"

import { checkPhone, formatPhoneInput } from "@/lib/phone"

describe("checkPhone", () => {
  it("accepts a full international number and keeps it in E.164", () => {
    expect(checkPhone("+2290197123456")).toMatchObject({ kind: "valid", e164: "+2290197123456" })
  })

  it("reads a national number against the account's country", () => {
    expect(checkPhone("0197123456", "BJ")).toMatchObject({ kind: "valid", e164: "+2290197123456" })
  })

  it("treats a leading 00 as the international prefix", () => {
    expect(checkPhone("002290197123456")).toMatchObject({ kind: "valid", e164: "+2290197123456" })
  })

  it("says empty for nothing typed", () => {
    expect(checkPhone("")).toEqual({ kind: "empty" })
    expect(checkPhone("   ")).toEqual({ kind: "empty" })
  })

  it("refuses letters, such as an extension the library would otherwise accept", () => {
    expect(checkPhone("+2290197123456 ext 12")).toEqual({ kind: "invalid" })
    expect(checkPhone("+1-800-FLOWERS")).toEqual({ kind: "invalid" })
  })

  it("refuses a number that is too short", () => {
    expect(checkPhone("+229 12")).toEqual({ kind: "invalid" })
  })
})

describe("formatPhoneInput", () => {
  it("formats while typing and keeps every digit", () => {
    const shown = formatPhoneInput("+2290197123456")
    expect(shown.startsWith("+229 ")).toBe(true)
    expect(shown.replace(/\D/g, "")).toBe("2290197123456")
  })

  it("leaves an empty field empty", () => {
    expect(formatPhoneInput("")).toBe("")
  })
})
