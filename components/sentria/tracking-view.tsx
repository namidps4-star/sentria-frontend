"use client"

import { useEffect, useMemo, useState } from "react"
import { Loader2 } from "@/lib/icons"

import { inAccountScope, readSectors } from "@/lib/activities"
import { readList } from "@/lib/answer"
import { API_BASE, apiFetch } from "@/lib/api"
import { taskKeyFor } from "@/lib/crm"
import { useTx } from "@/lib/i18n"
import { withOurSector } from "@/lib/sector"

import { AccountFreshnessNote, useAccountFreshness } from "./account-freshness"
import { SourceNotice } from "./not-measured"
import { RecommendationsBoard } from "./recommendations-board-view"

type ApiRecommendation = {
  equipment: string
  sector?: string | null
  business_type?: string | null
  severity: string
  date: string
  message: string
  risk_score?: number | null
  alert_key?: string | null
  /** From the API (P-RECAPI). Absent from an API that has not been redeployed. */
  task_key?: string | null
  /** Who to order from, when the upload named one (F-SUPPLIER). */
  supplier?: { name: string; phone?: string | null; email?: string | null } | null
  recommended_action: string
  action_category: string
  reasoning?: string | null
}

/** How long the board waits for the API before it shows the retry notice. */
const LOAD_TIMEOUT_MS = 15000

/* The tracking board for every department (P-TRACK, B-15). The logistics
   board inside the dashboard derives its cards from the chain; this one
   takes every recommendation the account's sectors and activity produce.

   Each card's id is its task key (taskKeyFor), the key the dashboard's
   "Mark handled" and the calendar use, so a task closed anywhere shows
   as done here. Repeat alerts on the same equipment for the same issue
   are one task: the most recent one stands for it. */
export function TrackingView() {
  const tx = useTx()
  const lang = tx("fr", "en")
  const freshness = useAccountFreshness()

  const [recommendations, setRecommendations] = useState<ApiRecommendation[]>([])
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  // "Try again" on the notice: a new read.
  const [attempt, setAttempt] = useState(0)
  const [sectors, setSectors] = useState<string[]>([])
  const [businessType, setBusinessType] = useState<string | null>(null)

  useEffect(() => {
    setSectors(readSectors())

    try {
      setBusinessType(localStorage.getItem("sentria_business_type"))
    } catch {
      setBusinessType(null)
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    setFailed(false)

    // A read that never answers (slow host, dropped connection) must end in
    // the retry notice, not an endless spinner.
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), LOAD_TIMEOUT_MS)

    apiFetch(`${API_BASE}/recommendations?limit=100&lang=${lang}`, { signal: controller.signal })
      .then((r) => readList<ApiRecommendation>(r, "recommendations"))
      .then((answer) => {
        if (cancelled) return

        // The API answers a failed read with 200, an empty list and an
        // error beside it. That is not "nothing to track" (L4).
        if (!answer.ok) throw new Error(answer.reason)

        setRecommendations(answer.rows.map(withOurSector))
      })
      .catch((error) => {
        console.error("Failed to load recommendations for tracking:", error)
        if (!cancelled) setFailed(true)
      })
      .finally(() => {
        clearTimeout(timer)
        if (!cancelled) setLoaded(true)
      })

    return () => {
      cancelled = true
      clearTimeout(timer)
      controller.abort()
    }
  }, [lang, attempt])

  const cards = useMemo(() => {
    const byTask = new Map<string, ApiRecommendation & { id: string }>()

    for (const rec of inAccountScope(recommendations, sectors, businessType)) {
      // Rows without an alert_key fall back to the id the dashboard and
      // the calendar give them, so "Mark handled" still lands here.
      const fallbackId = [
        rec.alert_key ?? "",
        rec.equipment,
        rec.date,
        rec.action_category,
        rec.recommended_action,
      ].join("::")
      const id = taskKeyFor({ ...rec, id: fallbackId })
      const seen = byTask.get(id)

      if (!seen || (rec.date ?? "") > (seen.date ?? "")) {
        byTask.set(id, { ...rec, id })
      }
    }

    return Array.from(byTask.values())
  }, [recommendations, sectors, businessType])

  if (!loaded) {
    return (
      <div className="flex items-center gap-2 rounded-3xl border border-border bg-card p-6 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        {tx("Chargement du suivi…", "Loading tracking…")}
      </div>
    )
  }

  if (failed) {
    return (
      <SourceNotice
        title={tx(
          "Non mesuré : les recommandations n'ont pas pu être chargées.",
          "Not measured: the recommendations could not be loaded."
        )}
        detail={tx(
          "Un tableau vide ici ne voudrait pas dire que rien n'est à suivre.",
          "An empty board here would not mean there is nothing to track."
        )}
        onRetry={() => {
          setLoaded(false)
          setAttempt((n) => n + 1)
        }}
      />
    )
  }

  return (
    <div className="space-y-4">
      {/* An empty board reads as "nothing to do": only true if the data is recent (L4). */}
      <AccountFreshnessNote assessment={freshness} />
      <RecommendationsBoard
        recommendations={cards}
        unmeasured={freshness.kind === "stale"}
        noData={freshness.loaded && freshness.kind === "unknown"}
      />
    </div>
  )
}
