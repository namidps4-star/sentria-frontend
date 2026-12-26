/* The food plant's four tiles. Each counts what its label says, by
 * alert_key, so a failed hygiene check is never read as a temperature
 * deviation, and a deviation is never read as a warning count. */

import { countAlerts } from "./alert-count"
import { localized, type Localized } from "./i18n"

type Keyed = { alert_key?: string | null }

/** A failed hygiene check (the stop is here) and the forecast of one. */
export const HYGIENE_KEYS = ["industry.hygiene.failed", "industry.hygiene.shutdown_risk"]

export const isHygiene = (a: Keyed) => a.alert_key != null && HYGIENE_KEYS.includes(a.alert_key)

/** Product temperature out of range, critical, or undercooked. */
export const isFoodTemp = (a: Keyed) => (a.alert_key ?? "").startsWith("industry.food_temp.")

export type ActivityKpi = {
  label: Localized
  value: string
  delta?: Localized
  up: boolean
  match?: (alert: Keyed) => boolean
}

export function foodPlantKpis(a: (Keyed & { equipment: string })[]): ActivityKpi[] {
  const hygiene = countAlerts(a.filter(isHygiene))
  const temp = countAlerts(a.filter(isFoodTemp))

  return [
    {
      label: localized("Arrêts et risques sanitaires", "Hygiene stops and risks"),
      value: String(hygiene),
      match: isHygiene,
      delta: hygiene > 0 ? localized("À traiter", "Act now") : localized("OK", "OK"),
      up: hygiene === 0,
    },
    {
      label: localized("Écarts de température", "Temperature deviations"),
      value: String(temp),
      match: isFoodTemp,
      delta: localized("Surveiller", "Watch"),
      up: temp === 0,
    },
    {
      label: localized("Lignes en alerte", "Lines with alerts"),
      value: String(new Set(a.map((x) => x.equipment)).size),
      delta: localized("Live", "Live"),
      up: true,
    },
    {
      label: localized("Total alertes", "Total alerts"),
      value: String(countAlerts(a)),
      delta: localized("Session", "Session"),
      up: true,
    },
  ]
}
