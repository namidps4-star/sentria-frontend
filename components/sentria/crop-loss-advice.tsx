"use client"

import type { CropReason, CropRepeat, CropTiming } from "@/lib/disposals"
import { useTx } from "@/lib/i18n"
import { useCropName, useReasonNames } from "./crop-loss-fields"

/* What went wrong with crop losses (F-AGRIN-5 step 2), worded from the codes
 * the API sends: each loss against the date it should have kept until, and
 * the reasons that keep coming back in one store or on one crop. */

function useDuration() {
  const tx = useTx()
  return (days: number) => {
    if (days < 45) return tx(`${days} jour${days > 1 ? "s" : ""}`, `${days} day${days > 1 ? "s" : ""}`)
    const months = Math.round(days / 30)
    return tx(`${months} mois`, `${months} month${months > 1 ? "s" : ""}`)
  }
}

export function useTimingLine() {
  const tx = useTx()
  const duration = useDuration()

  return (t: CropTiming, reason: CropReason | "" | undefined): string => {
    const d = duration(t.days)
    if (t.timing === "late") return tx(`Gardé ${d} après sa limite\u00a0: vendez ou transformez plus tôt.`, `Kept ${d} past its limit: sell or process sooner.`)
    if (t.timing === "near_limit") return tx("Perdu à sa limite\u00a0: vendez un peu plus tôt la prochaine fois.", "Lost at its limit: sell a little earlier next time.")
    return reason === "pests"
      ? tx(`Ravageurs ${d} avant sa limite\u00a0: nettoyez et traitez le magasin avant de le remplir.`, `Pests got in ${d} before its limit: clean and treat the store before restocking.`)
      : tx(`Pourri ${d} avant sa limite\u00a0: vérifiez l'humidité, la chaleur et les fuites du magasin.`, `Rotted ${d} before its limit: check the store for damp, heat and leaks.`)
  }
}

export function CropRepeats({ repeats, money }: { repeats: CropRepeat[]; money: (value: number) => string }) {
  const tx = useTx()
  const reasons = useReasonNames()
  const cropName = useCropName()

  if (repeats.length === 0) return null

  const fix: Record<CropReason, string> = {
    rot: tx("Vérifiez le toit, le sol et l'aération.", "Check the roof, the floor and the airflow."),
    pests: tx("Traitez le magasin et utilisez des sacs hermétiques.", "Treat the store and use sealed bags."),
    weather: tx("Surélevez et couvrez le stock avant les pluies.", "Raise and cover the stock before the rains."),
    theft: tx("Fermez à clé et comptez le stock à chaque passage.", "Lock it and count the stock at each visit."),
    other: tx("Cherchez ce que ces pertes ont en commun.", "Look at what these losses have in common."),
  }

  return (
    <div data-testid="crop-repeats" className="mb-3 rounded-2xl bg-[#1f1f1d] px-4 py-3">
      <p className="text-xs font-bold uppercase tracking-wider text-white/55">
        {tx(`Pertes qui se répètent · ${repeats[0].days} derniers jours`, `Losses that repeat · last ${repeats[0].days} days`)}
      </p>
      <ul className="mt-2 space-y-1.5">
        {repeats.slice(0, 3).map((p) => {
          const name = p.kind === "store" ? p.store ?? "" : cropName(p.crop ?? "")
          return (
            <li key={`${p.kind}-${name}-${p.reason}`} data-testid="crop-repeat" className="text-sm">
              <span className="font-semibold">{name}</span>
              {tx(
                `\u00a0: ${reasons[p.reason].toLowerCase()} ${p.count} fois, ${money(p.value)} perdus. `,
                `: ${reasons[p.reason].toLowerCase()} ${p.count} times, ${money(p.value)} lost. `
              )}
              <span className="text-white/70">{fix[p.reason]}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
