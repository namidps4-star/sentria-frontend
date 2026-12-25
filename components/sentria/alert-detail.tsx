"use client"

import { useEffect, useRef } from "react"

import { demotion, demotionSentence } from "@/lib/demotion"
import { useTx } from "@/lib/i18n"
import { Check, X } from "@/lib/icons"
import { wrongRecord } from "@/lib/software-link"
import { supplierFromParams } from "@/lib/supplier"
import type { AlertParams } from "@/lib/value-at-risk"
import { cn } from "@/lib/utils"
import { AssetArt, Meters, type AlertAsset } from "./alert-parts"
import { ACTION, BIG, FLAT_LINK } from "./cart-parts"
import { RelativeTime } from "./relative-time"
import { SoftwareFix } from "./software-fix"
import { DemotedTag, LossTag, SeverityTag, ValueTag } from "./status-tag"
import { SupplierActions } from "./supplier-actions"

/** One of the steps down the line; the last one has no line under it. */
function Step({ n, title, last, children }: { n: number; title: string; last?: boolean; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex flex-col items-center" aria-hidden="true">
        <span className={cn("flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold", last ? "bg-accent text-accent-foreground" : "bg-white/10")}>{n}</span>
        {!last && <span className="my-1 w-0.5 flex-1 bg-white/15" />}
      </span>
      <div className={cn("min-w-0 flex-1", !last && "pb-4")}>
        <p className="text-[10px] font-extrabold uppercase tracking-widest text-sidebar-foreground/65">{title}</p>
        {children}
      </div>
    </li>
  )
}

/** The open alert, in a black box beside the table: the two meters, what happened, why, and what to do now. */
export function AlertDetail({ alert, risk, confidence, category, why, action, context, handled, onHandled, onRecommendation, onClose, error, locale }: {
  alert: AlertAsset & { date: string; message: string; params?: AlertParams }
  risk: number | null
  confidence: number | null
  /** The four below come from the recommendation: absent until there is one. */
  category?: string
  why?: string
  action?: string
  onRecommendation?: () => void
  context: string
  handled: boolean
  /** Absent when there is nothing to mark. */
  onHandled?: () => void
  onClose: () => void
  error: string | null
  locale: string
}) {
  const tx = useTx()
  const box = useRef<HTMLDivElement>(null)
  const lowered = demotion(alert.params)
  const wrong = wrongRecord(alert.alert_key, alert.params)

  // On a narrow screen the box stands under the whole list: a tap would seem to do nothing.
  useEffect(() => {
    const el = box.current
    const oneColumn = el?.parentElement && getComputedStyle(el.parentElement).gridTemplateColumns.split(" ").length === 1
    if (el && oneColumn) el.scrollIntoView({ block: "start", behavior: "smooth" })
  }, [])

  return (
    <div ref={box} data-alert-detail="" className="min-w-0 scroll-mt-4 self-start border border-sidebar-border bg-sidebar p-5 text-sidebar-foreground sm:p-6 @4xl:sticky @4xl:top-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-sidebar-foreground/65">{tx("Détails de l'alerte", "Alert detail")}</p>
          <AssetArt alert={alert} tone="dark" className="mt-2 h-28 w-28" />
        </div>
        <button type="button" onClick={onClose} aria-label={tx("Fermer les détails", "Close the detail")} className={cn(ACTION, "w-14 flex-none bg-white/10")}>
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <h4 className={cn(BIG, "mt-3.5 break-words text-[38px] leading-none")}>{alert.equipment}</h4>
      <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm text-sidebar-foreground/65">
        <SeverityTag severity={alert.severity} tx={tx} size="sm" />
        <ValueTag params={alert.params} tx={tx} size="sm" />
        <LossTag params={alert.params} tx={tx} size="sm" />
        <DemotedTag params={alert.params} tx={tx} size="sm" />
        {category && <span data-alert-category="">{category}</span>}
        <RelativeTime date={alert.date} fullDate={new Date(alert.date).toLocaleString(locale)} />
      </div>
      {lowered && <p className="mt-4 bg-white/10 px-4 py-3 text-[13px] leading-5 text-sidebar-foreground/85">{demotionSentence(lowered, tx)}</p>}

      <Meters large risk={risk} confidence={confidence} critical={alert.severity === "CRITICAL"} className="mt-6" />

      <ol data-alert-steps="" className="mt-6">
        <Step n={1} title={tx("Ce qui s'est passé", "What happened")}>
          <p className="mt-1 break-words text-base font-bold leading-snug">{alert.message}</p>
        </Step>
        {why && (
          <Step n={2} title={tx("Pourquoi", "Why")}>
            <p className="mt-1 text-sm leading-6 text-sidebar-foreground/80">{why}</p>
          </Step>
        )}
        <Step n={why ? 3 : 2} title={tx("À faire maintenant", "Do this now")} last>
          <div data-alert-action="" className="mt-1.5 bg-brand p-4 text-brand-foreground">
            <p className="break-words text-lg font-semibold leading-snug tracking-tight">
              {action ?? tx("Analyse en cours, recommandation bientôt disponible.", "Analysis in progress, a recommendation is coming.")}
            </p>
            {wrong && <SoftwareFix key={alert.equipment} product={alert.equipment} counted={wrong.counted} tone="lime" className="mt-3" />}
          </div>
        </Step>
      </ol>

      <SupplierActions supplier={supplierFromParams(alert.params)} tone="dark" className="mt-4" />
      <p className="mt-4 text-[13px] leading-5 text-sidebar-foreground/65">{context}</p>

      {handled ? (
        <div role="status" className="mt-4 bg-white/10 px-4 py-3">
          <p className="flex items-center gap-1.5 text-sm font-semibold"><Check className="h-4 w-4 text-brand" aria-hidden="true" />{tx("Résultat", "Outcome")}</p>
          <p className="mt-1 text-sm leading-snug text-sidebar-foreground/85">{tx("Traité. SentrIA continue de surveiller cet actif pour confirmer l'effet.", "Handled. SentrIA keeps watching this asset to confirm the effect.")}</p>
        </div>
      ) : onHandled && (
        <div className="mt-4 flex">
          <button type="button" onClick={onHandled} className={cn(ACTION, "bg-white/10")}>
            {tx("Traité", "Handled")}
            <Check className="h-5 w-5 shrink-0" aria-hidden="true" />
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 bg-[var(--tag-critical-bg)] px-3 py-2 text-[13px] leading-snug text-[var(--tag-critical-fg)]">{error}</p>}
      <button type="button" disabled={!onRecommendation} onClick={onRecommendation} className={cn(FLAT_LINK, "mt-2")}>{tx("Voir la recommandation", "See the recommendation")}</button>
    </div>
  )
}
