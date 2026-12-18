import { describe, expect, it } from "vitest"
import { foodPlantKpis, isHygiene } from "@/lib/food-plant-kpis"
import { industryPriorityAlerts } from "@/components/sentria/industry-view"

// The cashew group's plant: one critical product temperature, one stopped
// line, one failed hygiene check.
const plant = [
  { equipment: "Drying oven 1", alert_key: "industry.food_temp.critical", severity: "CRITICAL", message: "", date: "2026-12-01T08:00:00+00:00" },
  { equipment: "Shelling line 2", alert_key: "industry.production.critical", severity: "CRITICAL", message: "", date: "2026-12-01T08:00:00+00:00" },
  { equipment: "Peeling line", alert_key: "industry.hygiene.failed", severity: "CRITICAL", message: "", date: "2026-12-01T08:00:00+00:00" },
]

describe("food plant tiles", () => {
  it("count each tile by its own alert keys", () => {
    const [hygiene, temp, lines, total] = foodPlantKpis(plant)
    expect(hygiene.label.en).toBe("Hygiene stops and risks")
    expect(hygiene.value).toBe("1")
    expect(temp.label.en).toBe("Temperature deviations")
    expect(temp.value).toBe("1")
    expect(lines.value).toBe("3")
    expect(total.value).toBe("3")
  })

  it("count a hygiene forecast as a hygiene alert, and a machine fault as neither", () => {
    const [hygiene, temp] = foodPlantKpis([
      { equipment: "Line A", alert_key: "industry.hygiene.shutdown_risk" },
      { equipment: "Line B", alert_key: "industry.machine.failure" },
    ])
    expect(hygiene.value).toBe("1")
    expect(temp.value).toBe("0")
  })

  it("show the failed hygiene check on the hygiene card, so it never reads all clear", () => {
    const own = industryPriorityAlerts("hygiene-lead-time", plant)
    expect(own.map((a) => a.equipment)).toEqual(["Peeling line"])
    expect(plant.filter(isHygiene)).toHaveLength(1)
  })

  it("count a product temperature alert on the temperature card", () => {
    const own = industryPriorityAlerts("temperature", plant)
    expect(own.map((a) => a.equipment)).toEqual(["Drying oven 1"])
  })
})
