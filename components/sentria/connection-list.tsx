"use client"

import { useState } from "react"

import { ago, changeConnection, connectionState, errorText, problemText, removeConnection, type Connection, type ConnectionState } from "@/lib/connections"
import { useTx } from "@/lib/i18n"
import { cn } from "@/lib/utils"

import { ConnectColumns } from "./connect-columns"
import type { ConnectSite } from "./connect-panel"

const KIND_WORDS = { email: ["Email", "Email"], api: ["API", "API"], connector: ["Connecteur", "Connector"] } as const
const DAYS: [number, string, string][] = [[1, "L", "M"], [2, "M", "T"], [3, "M", "W"], [4, "J", "T"], [5, "V", "F"], [6, "S", "S"], [7, "D", "S"]]

const TONE: Record<ConnectionState, string> = {
  active: "bg-brand text-[#141414]",
  waiting: "bg-muted text-muted-foreground",
  late: "bg-[var(--amber,#ffb84d)]/25 text-foreground",
  held: "bg-[var(--amber,#ffb84d)]/25 text-foreground",
  problem: "bg-destructive/15 text-destructive",
}

/** What is connected on this site, with its real state: "Active" only once a file came through. */
export function ConnectionList({ site, list, loaded, onChanged }: { site: ConnectSite; list: Connection[]; loaded: boolean; onChanged: () => void }) {
  const tx = useTx()
  const [checking, setChecking] = useState<Connection | null>(null)
  const [asking, setAsking] = useState<string | null>(null)
  const [message, setMessage] = useState("")

  if (!loaded) return null

  const words: Record<ConnectionState, string> = {
    active: tx("Actif", "Active"),
    waiting: tx("En attente du premier fichier", "Waiting for the first file"),
    late: tx("En retard", "Late"),
    held: tx("À vérifier", "Needs a look"),
    problem: tx("Problème", "Problem"),
  }

  async function act(run: () => ReturnType<typeof removeConnection>) {
    setMessage("")
    const done = await run()

    if (!done.ok) setMessage(errorText(done.code, tx))
    else onChanged()

    setAsking(null)
  }

  return (
    <div className="mt-6 border-t border-border pt-5" data-testid="connection-list">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{tx("Connecté à ce site", "Connected to this site")}</p>

      {list.length === 0 ? (
        <p data-testid="connection-empty" className="mt-2 text-sm text-muted-foreground">{tx("Rien n'est connecté pour l'instant. Les fichiers envoyés à la main fonctionnent toujours.", "Nothing is connected yet. Files sent by hand still work.")}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {list.map((c) => {
            const state = connectionState(c)
            const [fr, en] = KIND_WORDS[c.kind]

            return (
              <li key={c.id} data-testid="connection-row" data-state={state} className="rounded-2xl bg-muted px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 text-sm font-semibold">
                    {c.label || tx("Tout logiciel", "Any software")} <span className="font-normal text-muted-foreground">· {tx(fr, en)}</span>
                  </p>
                  <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold", TONE[state])}>{words[state]}</span>
                </div>

                <p className="mt-1 text-xs text-muted-foreground">
                  {state === "waiting" && c.kind === "connector" && c.pair_expires_at && !c.computer_name
                    ? tx("Code créé. À saisir dans le Connecteur.", "Code made. Type it in the Connector.")
                    : c.last_received_at
                      ? tx(`Dernier fichier ${ago(c.last_received_at, tx)}, ${c.last_rows ?? 0} lignes.`, `Last file ${ago(c.last_received_at, tx)}, ${c.last_rows ?? 0} rows.`)
                      : tx("Aucun fichier reçu.", "No file received yet.")}
                  {c.computer_name ? ` ${tx("Ordinateur", "Computer")}: ${c.computer_name}.` : ""}
                </p>

                {(state === "problem" || state === "held" || state === "late") && (
                  <p className="mt-1 text-xs font-medium" data-testid="connection-problem">
                    {state === "late" ? tx("Aucun fichier récent. Vos alertes de stock vieillissent.", "No recent file. Your stock alerts are getting old.") : problemText(c.last_problem, tx)}
                  </p>
                )}

                {c.kind === "connector" && c.status !== "waiting" && <ScheduleEditor c={c} onChanged={onChanged} />}

                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {state === "held" && (
                    <button type="button" data-testid="connection-check" onClick={() => setChecking(c)} className="rounded-full bg-foreground px-3 py-1.5 text-xs font-semibold text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      {tx("Vérifier les colonnes", "Check the columns")}
                    </button>
                  )}
                  {c.kind === "connector" && c.computer_name && (
                    <button type="button" data-testid="connection-now" onClick={() => void act(() => changeConnection(c.id, { run_now: true }))} className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      {tx("Télécharger maintenant", "Download now")}
                    </button>
                  )}
                  {asking === c.id ? (
                    <>
                      <span className="text-xs">{tx("Retirer cette connexion ? Sa clé cesse de marcher.", "Remove this connection? Its key stops working.")}</span>
                      <button type="button" data-testid="connection-remove-yes" onClick={() => void act(() => removeConnection(c.id))} className="rounded-full bg-destructive px-3 py-1.5 text-xs font-semibold text-destructive-foreground">{tx("Retirer", "Remove")}</button>
                      <button type="button" onClick={() => setAsking(null)} className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold">{tx("Garder", "Keep")}</button>
                    </>
                  ) : (
                    <button type="button" data-testid="connection-remove" onClick={() => setAsking(c.id)} className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      {tx("Retirer", "Remove")}
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {message && <p role="alert" className="mt-3 rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs font-medium text-destructive">{message}</p>}

      {checking && <ConnectColumns site={site} connection={checking} onClose={() => setChecking(null)} onDone={() => { setChecking(null); onChanged() }} />}
    </div>
  )
}

/** When the Connector downloads: weekdays and a time. */
function ScheduleEditor({ c, onChanged }: { c: Connection; onChanged: () => void }) {
  const tx = useTx()
  const days = c.schedule.days ?? [1, 2, 3, 4, 5, 6, 7]
  const time = c.schedule.time ?? "06:00"

  const save = async (next: { days?: number[]; time?: string }) => {
    const done = await changeConnection(c.id, { schedule: { days: next.days ?? days, time: next.time ?? time } })

    if (done.ok) onChanged()
  }

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2" data-testid="schedule">
      <span className="text-xs text-muted-foreground">{tx("Télécharge à", "Downloads at")}</span>
      <input
        type="time"
        value={time}
        aria-label={tx("Heure du téléchargement", "Download time")}
        onChange={(e) => e.target.value && void save({ time: e.target.value })}
        className="rounded-lg border border-border bg-background px-2 py-1 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <div className="flex gap-1" role="group" aria-label={tx("Jours", "Days")}>
        {DAYS.map(([n, fr, en]) => {
          const on = days.includes(n)

          return (
            <button
              key={n}
              type="button"
              aria-pressed={on}
              onClick={() => {
                const next = on ? days.filter((d) => d !== n) : [...days, n].sort()

                if (next.length) void save({ days: next })
              }}
              className={cn("h-7 w-7 rounded-full border text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", on ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground")}
            >
              {tx(fr, en)}
            </button>
          )
        })}
      </div>
    </div>
  )
}
