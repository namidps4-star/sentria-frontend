"use client"

import { useEffect, useMemo, useState } from "react"

import { readCompanyName } from "@/lib/company"
import { fetchContractors, taskKeyFor, type Assignment, type Contractor } from "@/lib/crm"
import { rankForDispatch } from "@/lib/dispatch"
import { useTx, type Tx } from "@/lib/i18n"
import { Check, UserRound } from "@/lib/icons"
import { formatAmount } from "@/lib/locale"
import { enterAt } from "@/lib/motion"
import { useCanSeeAmounts } from "@/lib/use-plan"
import { asRecord, valueAtRisk, type AlertParams } from "@/lib/value-at-risk"
import { DispatchPanel } from "./dispatch-panel"
import { NotMeasuredFigure } from "./not-measured"
import { StatusTag } from "./status-tag"

/* Silent clients (H-WHOLE-SILENT), on a pharma wholesaler's Dashboard: the
 * pharmacies that stopped ordering at their usual rhythm, worst first. One
 * card per pharmacy, with the call to make, a rep to send and a "called"
 * mark that closes the task the board and the calendar track. */

export const SILENT_KEY = "health.wholesale.client_silent"

export type SilentAlert = {
  equipment: string
  severity: string
  alert_key?: string | null
  params?: AlertParams
}

export type SilentRecommendation = {
  id: string
  equipment: string
  alert_key?: string | null
  task_key?: string | null
  recommended_action: string
}

export type SilentRef = { equipment: string; alert_key?: string | null }

type Row = {
  key: string
  ref: SilentRef
  client: string
  critical: boolean
  days: number | null
  usual: number | null
  money: { value: number; currency: string } | null
  action: string
}

const num = (value: unknown) => {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null
}

export function silentRows(alerts: SilentAlert[], recs: SilentRecommendation[], tx: Tx): Row[] {
  return alerts
    .filter((a) => a.alert_key === SILENT_KEY)
    .map((a) => {
      const p = asRecord(a.params) ?? {}
      const rec = recs.find((r) => r.alert_key === SILENT_KEY && r.equipment === a.equipment)
      const key = rec ? taskKeyFor(rec) : taskKeyFor({ equipment: a.equipment, alert_key: SILENT_KEY, id: SILENT_KEY })

      return {
        key,
        ref: { equipment: a.equipment, alert_key: SILENT_KEY },
        client: typeof p.client === "string" && p.client.trim() ? p.client : a.equipment,
        critical: a.severity.toUpperCase() === "CRITICAL",
        days: num(p.days),
        usual: num(p.usual),
        money: valueAtRisk(a.params),
        action:
          rec?.recommended_action ||
          tx(
            "Appeler cette pharmacie aujourd'hui pour savoir pourquoi elle ne commande plus.",
            "Call this pharmacy today to find out why it stopped ordering."
          ),
      }
    })
    .sort((x, y) => Number(y.critical) - Number(x.critical) || ratio(y) - ratio(x))
}

const ratio = (row: Row) => (row.days ?? 0) / (row.usual ?? 1)

export function SilentClients({
  alerts,
  recommendations,
  taskMap,
  zeroUnknown,
  alertsLoaded,
  onCalled,
  onAssign,
}: {
  alerts: SilentAlert[]
  recommendations: SilentRecommendation[]
  taskMap: Record<string, Assignment>
  /** The alerts did not answer or are stale: an empty list proves nothing. */
  zeroUnknown: boolean
  alertsLoaded: boolean
  onCalled: (taskKey: string, ref: SilentRef) => void
  onAssign: (taskKey: string, ref: SilentRef, personId: string) => Promise<boolean>
}) {
  const tx = useTx()
  const canSeeAmounts = useCanSeeAmounts()
  const rows = useMemo(() => silentRows(alerts, recommendations, tx), [alerts, recommendations, tx])
  const hasRows = rows.length > 0

  const [contractors, setContractors] = useState<Contractor[]>([])
  const [peopleLoaded, setPeopleLoaded] = useState(false)
  const [open, setOpen] = useState<string | null>(null)

  useEffect(() => {
    if (!hasRows) return

    let alive = true

    fetchContractors(readCompanyName()).then((result) => {
      if (!alive) return
      if (result.ok) setContractors(result.data)
      setPeopleLoaded(true)
    })

    return () => {
      alive = false
    }
  }, [hasRows])

  if (!alertsLoaded) return null

  const priced = rows.filter((r) => r.money)
  const currencies = new Set(priced.map((r) => r.money?.currency))
  const total = currencies.size === 1 ? priced.reduce((sum, r) => sum + (r.money?.value ?? 0), 0) : null
  const currency = currencies.size === 1 ? [...currencies][0] ?? "" : ""
  const showMoney = canSeeAmounts && total !== null
  const proGate = !canSeeAmounts && priced.length > 0
  const critical = rows.filter((r) => r.critical).length
  const watch = rows.length - critical

  return (
    <section data-testid="silent-clients" className="t-enter mb-6" style={enterAt(1)} aria-labelledby="silent-clients-title">
      <h2 id="silent-clients-title" className="font-heading text-xl font-semibold tracking-tight">
        {tx("Clients silencieux", "Silent clients")}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {tx("Les clients qui ont cessé de commander à leur rythme habituel, du plus urgent au moins urgent.", "Clients who stopped ordering at their usual rhythm, worst first.")}
      </p>

      {!hasRows ? (
        <div data-testid="silent-empty" className="squircle mt-4 rounded-[28px] border border-border bg-card p-5 text-sm text-muted-foreground">
          {zeroUnknown ? (
            <p data-testid="silent-not-measured" className="flex items-center gap-3">
              <NotMeasuredFigure className="font-heading text-3xl" />
              {tx("Non mesuré : les dernières alertes n'ont pas pu être lues.", "Not measured: the latest alerts could not be read.")}
            </p>
          ) : (
            <p>
              {tx(
                "Aucun client n'a cessé de commander à son rythme habituel. Ce contrôle lit la colonne order_date de votre fichier de commandes.",
                "No client has stopped ordering at their usual rhythm. This check reads the order_date column of your orders file."
              )}
            </p>
          )}
        </div>
      ) : (
        <>
          <div data-testid="silent-hero" className="tags-light squircle mt-4 grid gap-5 rounded-[28px] bg-brand p-4 text-[#141414] sm:grid-cols-[18rem_1fr] sm:items-center sm:p-5">
            <div className="squircle rounded-[22px] bg-[var(--ink)] px-5 py-5 text-white">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/55">
                {showMoney || proGate ? tx("En jeu par mois", "At stake a month") : tx("Clients silencieux", "Silent clients")}
              </p>
              {proGate ? (
                <p data-testid="silent-pro" className="mt-3 text-sm text-white/75">
                  {tx("Les montants viennent avec Pro.", "Amounts come with Pro.")}
                </p>
              ) : (
                <p className="mt-3 flex items-baseline font-heading font-semibold leading-none tracking-tight text-brand">
                  <span data-testid="silent-total" className="text-5xl tabular-nums">
                    {showMoney ? formatAmount(total ?? 0, "", tx) : rows.length}
                  </span>
                  {showMoney && currency && <span className="ml-2 text-base text-white/80">{currency}</span>}
                </p>
              )}
              <span className="mt-4 block h-1 w-10 rounded-full bg-brand" aria-hidden="true" />
              {showMoney && priced.length < rows.length && (
                <p className="mt-3 text-[12px] text-white/55">
                  {tx(`${rows.length - priced.length} sans montant dans le fichier`, `${rows.length - priced.length} with no amount in the file`)}
                </p>
              )}
            </div>

            <div className="px-1">
              <p className="flex items-baseline gap-2">
                <span data-testid="silent-count" className="font-heading text-4xl font-semibold tabular-nums">{rows.length}</span>
                <span className="text-sm font-semibold">
                  {tx(rows.length > 1 ? "clients ont cessé de commander" : "client a cessé de commander", rows.length > 1 ? "clients stopped ordering" : "client stopped ordering")}
                </span>
              </p>
              <div className="mt-4 flex h-2.5 gap-[3px]" role="img" aria-label={tx(`${critical} critiques, ${watch} à surveiller`, `${critical} critical, ${watch} to watch`)}>
                {critical > 0 && <div className="h-full rounded-full bg-[var(--tag-critical-bg)]" style={{ width: `${(critical / rows.length) * 100}%` }} />}
                {watch > 0 && <div className="h-full rounded-full bg-[var(--tag-watch-bg)]" style={{ width: `${(watch / rows.length) * 100}%` }} />}
              </div>
              <p className="mt-2 flex justify-between font-mono text-[11px] font-semibold uppercase tracking-[0.08em]">
                <span data-testid="silent-critical">{tx("Critiques", "Critical")} {critical}</span>
                <span data-testid="silent-watch">{tx("À surveiller", "To watch")} {watch}</span>
              </p>
            </div>
          </div>

          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((row, i) => {
              const task = taskMap[row.key]
              const called = task?.status === "done"

              return (
                <li
                  key={row.key}
                  data-testid="silent-card"
                  data-called={called ? "" : undefined}
                  className="t-enter squircle flex flex-col rounded-[28px] border border-border bg-card p-5 shadow-sm"
                  style={enterAt(i + 2)}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusTag tone={row.critical ? "danger" : "warning"} size="xs">
                      {row.critical ? tx("Critique", "Critical") : tx("À surveiller", "Watch")}
                    </StatusTag>
                    {row.days !== null && (
                      <span className="text-xs font-semibold text-muted-foreground">
                        {tx(`${row.days} jours sans commande`, `${row.days} days silent`)}
                      </span>
                    )}
                  </div>
                  <p className="mt-3 font-heading text-lg font-semibold leading-tight">{row.client}</p>

                  {row.money && (
                    <div className="mt-3">
                      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{tx("En jeu par mois", "At stake a month")}</p>
                      <p data-testid="silent-amount" className="mt-1 font-heading text-2xl font-semibold tabular-nums">
                        {canSeeAmounts ? formatAmount(row.money.value, row.money.currency, tx) : <span className="text-sm font-medium text-muted-foreground">{tx("Vient avec Pro", "Comes with Pro")}</span>}
                      </p>
                      {canSeeAmounts && <span className="mt-2 block h-1 w-8 rounded-full bg-brand" aria-hidden="true" />}
                    </div>
                  )}
                  {row.days !== null && row.usual !== null && (
                    <p className="mt-2 text-sm text-muted-foreground">
                      {tx("Silencieux depuis ", "Silent for ")}
                      <b className="font-semibold text-foreground">{tx(`${row.days} jours`, `${row.days} days`)}</b>
                      {tx(", commande d'habitude tous les ", ", usually every ")}
                      <b className="font-semibold text-foreground">{tx(`${row.usual} jours`, String(row.usual))}</b>
                    </p>
                  )}

                  <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{tx("À faire", "Do this")}</p>
                  <p data-testid="silent-action" className="mt-1 text-sm">{row.action}</p>

                  <div className="mt-auto flex flex-col gap-2 pt-4 print:hidden">
                    {called ? (
                      <StatusTag tone="success" size="sm" icon={Check}>
                        {tx("Appelé", "Called")}
                      </StatusTag>
                    ) : (
                      <>
                        <button
                          type="button"
                          data-testid="silent-assign"
                          aria-expanded={open === row.key}
                          onClick={() => setOpen((o) => (o === row.key ? null : row.key))}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-foreground px-4 py-2.5 text-xs font-bold text-background transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
                          {tx("Confier à un commercial", "Assign a rep")}
                        </button>
                        <button
                          type="button"
                          data-testid="silent-called"
                          onClick={() => onCalled(row.key, row.ref)}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-brand px-4 py-2.5 text-xs font-bold text-[#141414] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          {tx("Marquer comme appelé", "Mark as called")}
                        </button>
                      </>
                    )}
                  </div>

                  {open === row.key && !called && (
                    <div data-testid="silent-dispatch" className="mt-4 border-t border-border pt-4">
                      <DispatchPanel
                        taskKey={row.key}
                        ranked={rankForDispatch(contractors, task?.contractor_ids ?? [])}
                        loading={!peopleLoaded}
                        onDispatch={(personId) => onAssign(row.key, row.ref, personId)}
                      />
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
