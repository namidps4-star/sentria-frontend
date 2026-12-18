import { describe, expect, it } from "vitest"
import { CROP_LOSS_ACTIVITIES, CROP_NAMES, keepsUntil } from "@/lib/disposals"

describe("crop loss log", () => {
  it("works out the day a crop keeps until, like the API", () => {
    expect(keepsUntil("2026-03-02", 150)).toBe("2026-07-30")
    expect(keepsUntil("2026-12-20", 30)).toBe("2027-01-19")
    expect(keepsUntil("2028-02-28", 1)).toBe("2028-02-29")
  })

  it("names every crop the API has a profile for, in French and English", () => {
    const api = ["maize", "rice", "sorghum", "cowpea", "groundnut", "cocoa", "yam", "onion", "tomato", "cassava", "cashew"]
    for (const crop of api) {
      expect(CROP_NAMES[crop]?.fr, crop).toBeTruthy()
      expect(CROP_NAMES[crop]?.en, crop).toBeTruthy()
    }
  })

  it("shows on the farm, cooperative and silo dashboards only", () => {
    expect(CROP_LOSS_ACTIVITIES).toEqual(["exploitation-agricole", "cooperative-agricole", "silo-stockage"])
  })
})
