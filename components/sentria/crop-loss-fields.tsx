"use client"

import { CROP_NAMES, CROP_REASONS, keepsUntil, type CropReason, type DisposalDraft } from "@/lib/disposals"
import { useTx } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/* The crop loss form fields (F-AGRIN-5): crop, harvest date, the date it was
 * lost and store, then kilos, value and why. The date it kept until is shown as the farmer types,
 * from the same storage days the API uses. */

export const REASON_COLOR: Record<CropReason, string> = { rot: "#9b1c2a", pests: "#e0a100", weather: "#3b4bd6", theft: "#7a4fd6", other: "#555" }

export function useReasonNames(): Record<CropReason, string> {
  const tx = useTx()
  return {
    rot: tx("Pourriture", "Rot"),
    pests: tx("Ravageurs", "Pests"),
    weather: tx("Météo", "Weather"),
    theft: tx("Vol", "Theft"),
    other: tx("Autre", "Other"),
  }
}

export function useCropName() {
  const tx = useTx()
  return (key: string) => (CROP_NAMES[key] ? tx(CROP_NAMES[key].fr, CROP_NAMES[key].en) : key)
}

export function CropLossFields({
  draft,
  setDraft,
  crops,
  input,
  today,
}: {
  draft: DisposalDraft
  setDraft: (draft: DisposalDraft) => void
  crops: { crop: string; max_days: number }[]
  input: string
  today: string
}) {
  const tx = useTx()
  const reasons = useReasonNames()
  const cropName = useCropName()
  const crop = draft.crop ?? { reason: "rot" as CropReason, harvested_on: "", store: "" }
  const label = "block text-xs font-semibold text-white/70"
  const setCrop = (change: Partial<typeof crop>) => setDraft({ ...draft, crop: { ...crop, ...change } })

  return (
    <>
      <label className={cn(label, "sm:col-span-2")}>{tx("Culture", "Crop")}
        <select data-testid="crop-name" required value={draft.product} onChange={(e) => setDraft({ ...draft, product: e.target.value })} aria-label={tx("Culture", "Crop")} className={cn(input, "mt-1")}>
          <option value="">{tx("Choisir une culture", "Choose a crop")}</option>
          {crops.map((c) => (
            <option key={c.crop} value={c.crop}>{cropName(c.crop)}</option>
          ))}
        </select>
      </label>
      <label className={label}>{tx("Date de récolte", "Harvest date")}
        <input data-testid="crop-harvested" type="date" required max={draft.disposed_on || today} value={crop.harvested_on} onChange={(e) => setCrop({ harvested_on: e.target.value })} aria-label={tx("Date de récolte", "Harvest date")} className={cn(input, "mt-1 [color-scheme:dark]")} />
      </label>
      <label className={label}>{tx("Date de la perte", "Date lost")}
        <input data-testid="crop-lost-on" type="date" required min={crop.harvested_on || undefined} max={today} value={draft.disposed_on} onChange={(e) => setDraft({ ...draft, disposed_on: e.target.value })} aria-label={tx("Date de la perte", "Date lost")} className={cn(input, "mt-1 [color-scheme:dark]")} />
      </label>
      <label className={label}>{tx("Magasin", "Store")}
        <input data-testid="crop-store" value={crop.store} onChange={(e) => setCrop({ store: e.target.value })} placeholder={tx("ex. Magasin B", "e.g. Store B")} aria-label={tx("Magasin", "Store")} className={cn(input, "mt-1")} />
      </label>
      <label className={label}>{tx("Quantité (kg)", "Quantity (kg)")}
        <input data-testid="crop-qty" inputMode="decimal" value={draft.qty} onChange={(e) => setDraft({ ...draft, qty: e.target.value })} placeholder="0" aria-label={tx("Quantité (kg)", "Quantity (kg)")} className={cn(input, "mt-1")} />
      </label>
      <label className={label}>{tx("Valeur perdue", "Value lost")}
        <input data-testid="disposal-value" inputMode="decimal" value={draft.value} onChange={(e) => setDraft({ ...draft, value: e.target.value })} aria-label={tx("Valeur perdue", "Value lost")} className={cn(input, "mt-1")} />
      </label>
      <label className={label}>{tx("Pourquoi", "Why")}
        <select data-testid="crop-reason" value={crop.reason} onChange={(e) => setCrop({ reason: e.target.value as CropReason })} aria-label={tx("Pourquoi", "Why")} className={cn(input, "mt-1")}>
          {CROP_REASONS.map((r) => (
            <option key={r} value={r}>{reasons[r]}</option>
          ))}
        </select>
      </label>
    </>
  )
}

/** The date the chosen crop keeps until, from its harvest date. */
export function CropKeepsUntil({ draft, crops }: { draft: DisposalDraft; crops: { crop: string; max_days: number }[] }) {
  const tx = useTx()
  const cropName = useCropName()
  const profile = crops.find((c) => c.crop === draft.product)
  const harvested = draft.crop?.harvested_on
  const until = profile && harvested ? keepsUntil(harvested, profile.max_days) : null

  return (
  <p data-testid="crop-keeps-until" className="self-center rounded-2xl bg-brand/15 px-4 py-2.5 text-sm font-semibold text-brand sm:col-span-2">
    {until && profile
      ? tx(
          `Se garde jusqu'au ${fmt(until, "fr-FR")}\u00a0: ${profile.max_days} jours en magasin pour ${cropName(profile.crop).toLowerCase()}.`,
          `Keeps until ${fmt(until, "en-GB")}: ${profile.max_days} days in store for ${cropName(profile.crop).toLowerCase()}.`
        )
      : tx("Choisissez la culture et la date de récolte pour voir jusqu'à quand elle se garde.", "Choose the crop and harvest date to see how long it keeps.")}
  </p>
  )
}

export function fmt(iso: string, locale: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
}
