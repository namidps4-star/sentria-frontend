"use client"

import type { AlertParams } from "@/lib/value-at-risk"
import { useState } from "react"
import { ArrowRight, Shield, Sparkles } from "@/lib/icons"
import { sendAlertFeedback } from "@/lib/feedback"
import { setAssignmentStatus, taskKeyFor } from "@/lib/crm"
import { computeConfidence } from "@/lib/confidence"
import { localized, useTx, type Localized, type Tx, resolve } from "@/lib/i18n"
import { CATEGORY_LABEL, IMPACT_HINT } from "@/lib/recommendation-words"
import { recurrenceDays } from "@/lib/alert-count"
import { PartHead, riskPct } from "./alert-parts"
import { CHIP } from "./cart-parts"
import { Top5Lead, Top5Row, type Priority } from "./top5-parts"

type Alert = {
  equipment: string
  message: string
  severity: "WARNING" | "CRITICAL" | string
  date: string
  sector?: string | null
  alert_key?: string | null
  params?: AlertParams
}

type Recommendation = {
  equipment: string
  sector?: string | null
  severity: "WARNING" | "CRITICAL" | string
  date: string
  message: string
  risk_score?: number | null
  alert_key?: string | null
  /** The key the API gives every task (P-RECAPI), the one the board and the dashboard save under. */
  task_key?: string | null
  /** The department that raised it (the API sends it). */
  business_type?: string | null
  recommended_action: string
  action_category: string
  /**
   * Sent by the backend (/recommendations computes these in
   * pipeline/confidence.py). If they're ever missing — e.g. the endpoint
   * errored and the frontend is showing stale data — the helpers below
   * fall back to a clearly-labelled local estimate rather than hiding
   * this step of the decision loop entirely.
   */
  confidence?: number | null
  reasoning?: string | null
}

type ActionStatus = "done" | "dismissed"

type ActionRecord = {
  status: ActionStatus
  at: string
}

type RecommendationsPanelProps = {
  recommendations: Recommendation[]
  totalRecommendationsCount: number
  alerts: Alert[]
  opsType?: string | null
  /** The alerts did not load, or the data behind them is old (L4): an empty
   *  list is then not "all under control". */
  unmeasured?: boolean
  /** Opens the Tracking page: the "See all" link shows only when set. */
  onOpenTracking?: () => void
}

const OPS_TYPE_LABEL: Record<string, Localized> = {
  port: localized("Port & conteneurs", "Port & containers"),
  entrepot: localized("Entrepôt & manutention", "Warehouse & handling"),
  transport: localized("Transport & distribution", "Transport & distribution"),
  expedition: localized("Expédition", "Dispatch"),
  froid: localized("Chaîne du froid", "Cold chain"),
  multi: localized("Opérations logistiques", "Logistics operations"),
}

/**
 * The backend sends a real confidence score. This wrapper only falls back
 * to a local estimate when that field is missing, so the "how sure are we?"
 * step of the decision loop is never silently dropped.
 */
function confidenceOf(rec: Recommendation, recurrence: number): number {
  if (typeof rec.confidence === "number") {
    return Math.round(Math.max(0, Math.min(100, rec.confidence)))
  }

  return computeConfidence({
    riskScore: rec.risk_score,
    severity: rec.severity,
    recurrence,
  })
}

function reasoningOf(
  rec: Recommendation,
  recurrence: number,
  tx: Tx
): string {
  /* Written by the backend in the language it fired in, so it is passed
     through rather than re-derived. */
  if (rec.reasoning) return rec.reasoning

  const parts: string[] = []

  parts.push(
    rec.severity === "CRITICAL"
      ? tx(
          "Classé critique car le signal dépasse le seuil de sécurité attendu pour cet actif.",
          "Rated critical because the signal is past the safety threshold expected for this asset."
        )
      : tx(
          "Classé en surveillance car le signal s'écarte du comportement habituel de cet actif.",
          "Rated watch because the signal is drifting from this asset's usual behaviour."
        )
  )

  if (recurrence > 1) {
    parts.push(
      tx(
        `Cet actif a alerté sur ${recurrence} jours cette semaine.`,
        `This asset alerted on ${recurrence} days this week.`
      )
    )
  }

  return parts.join(" ")
}

/* The same key the tracking board and the dashboard save under (taskKeyFor),
   so a task handled here is the same task everywhere. The fallback id matches
   the board's for an API that does not send task_key. */
function actionKeyFor(rec: Recommendation): string {
  return taskKeyFor({
    ...rec,
    id: [rec.alert_key ?? "", rec.equipment, rec.date, rec.action_category, rec.recommended_action].join("::"),
  })
}

export function RecommendationsPanel({
  recommendations,
  totalRecommendationsCount,
  alerts,
  opsType,
  unmeasured = false,
  onOpenTracking,
}: RecommendationsPanelProps) {
  const tx = useTx()

  /** The params of the alert a recommendation came from: what the delivery
   *  advice reads (days of stock left). */
  const paramsOf = (rec: Recommendation) =>
    (
      alerts.find((a) => a.equipment === rec.equipment && a.date === rec.date) ??
      alerts.find((a) => a.equipment === rec.equipment && a.alert_key === rec.alert_key)
    )?.params

  /** Resolve a module-level pair. */
  const px = (text: Localized | undefined) => resolve(text, tx)

  /*
   * Closing the decision loop: once someone acts on a priority, SentrIA
   * remembers it and shows the result back. Without this, the panel is
   * just a smarter alert list — you could never tell what the system has
   * actually helped with.
   *
   * Stored in localStorage for now, which means it's per-browser: marking
   * something handled on a laptop won't show up on a phone. Moving this
   * to the backend is what makes the outcome trail real.
   */
  const [actionsLog, setActionsLog] = useState<Record<string, ActionRecord>>(
    () => {
      if (typeof window === "undefined") return {}

      try {
        return JSON.parse(
          localStorage.getItem("sentria_actions_log") || "{}"
        )
      } catch {
        return {}
      }
    }
  )

  const [actionError, setActionError] = useState<string | null>(null)

  function writeActionsLog(next: Record<string, ActionRecord>) {
    if (typeof window !== "undefined") {
      localStorage.setItem("sentria_actions_log", JSON.stringify(next))
    }
  }

  /* Saved on the server first (the same task the board shows). The local log
     only remembers what this browser shows; a refused save is rolled back and
     said out loud, never left looking handled. */
  function recordAction(
    key: string,
    status: ActionStatus,
    rec?: Recommendation
  ) {
    const before = actionsLog[key]
    const at = new Date().toLocaleTimeString(tx("fr-FR", "en-GB"), {
      hour: "2-digit",
      minute: "2-digit",
    })

    setActionError(null)
    setActionsLog((current) => {
      const next = { ...current, [key]: { status, at } }

      writeActionsLog(next)
      return next
    })

    setAssignmentStatus(key, status).then((result) => {
      if (result.ok) {
        // F-SUPPRESS: the server keeps the log per company, so an alert
        // dismissed again and again can be lowered.
        if (rec) {
          sendAlertFeedback(rec.alert_key, rec.equipment, status === "done" ? "acted" : "dismissed")
        }
        return
      }

      setActionError(px(result.detail))
      setActionsLog((current) => {
        const next = { ...current }

        if (before) next[key] = before
        else delete next[key]

        writeActionsLog(next)
        return next
      })
    })
  }

  if (recommendations.length === 0) {
    if (totalRecommendationsCount > 0) {
      return (
        <div className="flex items-center gap-3 rounded-3xl border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">
          <Sparkles className="h-4 w-4 shrink-0" />
          {unmeasured
            ? tx(
                "Aucune priorité urgente pour ce secteur dans les données dont nous disposons. Elles ne sont pas à jour : cela ne dit pas que tout va bien.",
                "No urgent priority for this sector in the data we hold. It is not up to date, so this does not say all is well."
              )
            : tx(
                "Aucune priorité urgente pour ce secteur pour le moment. Tout est sous contrôle ici.",
                "No urgent priority for this sector right now. Everything here is under control."
              )}
        </div>
      )
    }

    return null
  }

  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - 7)
  const recent = alerts.filter((a) => new Date(a.date) >= cutoff)

  const items = recommendations.map((rec): Priority => {
    const key = actionKeyFor(rec)
    const recurrence = recurrenceDays(rec.equipment, rec.alert_key, recent)
    return {
      asset: rec,
      category: px(CATEGORY_LABEL[rec.action_category] ?? CATEGORY_LABEL.other) ?? "",
      action: rec.recommended_action,
      risk: riskPct(rec.risk_score),
      confidence: confidenceOf(rec, recurrence),
      recurrence,
      params: paramsOf(rec),
      done: actionsLog[key],
      onDone: () => recordAction(key, "done", rec),
      onDismiss: () => recordAction(key, "dismissed", rec),
    }
  })
  const top = recommendations[0]
  const opsMeta = opsType ? OPS_TYPE_LABEL[opsType] : undefined

  return (
    <section data-testid="top5" className="@container pt-6">
      <PartHead
        title={tx(`Top ${items.length} priorités`, `Top ${items.length} priorities`)}
        sub={tx("classées par urgence, chacune avec son action", "ranked by urgency, each with its action")}
      >
        {opsMeta && (
          <span className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground">
            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
            {tx("Vue adaptée :", "Tailored view:")} {px(opsMeta)}
          </span>
        )}
        {onOpenTracking && (
          <button type="button" onClick={onOpenTracking} className={CHIP}>
            {tx("Tout voir dans le suivi", "See all in Tracking")}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </PartHead>

      <div className="mt-6 grid gap-2 @4xl:grid-cols-[23.25rem_minmax(0,1fr)]">
        <Top5Lead
          item={items[0]}
          why={reasoningOf(top, items[0].recurrence, tx)}
          impact={px(IMPACT_HINT[top.action_category] ?? IMPACT_HINT.other) ?? ""}
          error={actionError}
        />
        {items.length > 1 && (
          <div className="flex min-w-0 flex-col gap-2">
            {items.slice(1).map((item, i) => (
              <Top5Row key={`${item.asset.equipment}-${item.asset.alert_key}-${i}`} item={item} rank={i + 2} />
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
