"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { SITES_CHANGED_EVENT, activeSiteId } from "@/lib/active-site"
import { announceAlertsUpdated } from "@/lib/alerts-event"
import { changeConnection, errorText, listConnections, problemText, type Connection } from "@/lib/connections"
import { useTx } from "@/lib/i18n"
import { canRetry, listDay, listState, pickConnector } from "@/lib/live-list"

const BUTTON =
  "inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand px-6 py-2 text-[15px] font-bold text-brand-foreground transition-opacity hover:opacity-90 disabled:bg-muted disabled:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card sm:w-auto"

/** First on the pharmacy dashboard: how old the stock list is, and "Get new list". Only where a Connector is paired;
 *  a read that fails hides nothing that was already shown and never says "connected". */
export function StockListStrip() {
  const tx = useTx()
  const [shown, setShown] = useState<{ c: Connection; now: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")
  const latest = useRef(0)
  const known = useRef<{ id: string; at: string | null } | null>(null)

  const load = useCallback(async () => {
    const mine = ++latest.current
    const answer = await listConnections(activeSiteId() ?? "")
    // A slower answer for the site shown before must not replace this one.
    if (mine !== latest.current || !answer.ok) return

    const c = pickConnector(answer.connections)
    setShown(c ? { c, now: answer.now } : null)

    // A new list came while the page was open: the alerts on it are old now.
    if (c && known.current?.id === c.id && known.current.at !== c.last_received_at) announceAlertsUpdated()
    known.current = c ? { id: c.id, at: c.last_received_at } : null
  }, [])

  const state = shown ? listState(shown.c, shown.now) : null
  const pace = state?.at === "working" ? 10_000 : 60_000

  useEffect(() => {
    void load()
    const reread = () => {
      setShown(null)
      setProblem("")
      void load()
    }
    window.addEventListener(SITES_CHANGED_EVENT, reread)
    return () => window.removeEventListener(SITES_CHANGED_EVENT, reread)
  }, [load])

  useEffect(() => {
    const look = () => {
      if (document.visibilityState === "visible") void load()
    }
    const timer = window.setInterval(look, pace)
    document.addEventListener("visibilitychange", look)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", look)
    }
  }, [load, pace])

  if (!shown || !state) return null

  const { c, now } = shown

  async function ask() {
    setBusy(true)
    setProblem("")
    const done = await changeConnection(c.id, { run_now: true })
    if (done.ok) await load()
    else setProblem(errorText(done.code, tx))
    setBusy(false)
  }

  const from = c.last_received_at ? listDay(c.last_received_at, now, tx) : ""
  const last = from ? tx(` Dernière liste : celle ${from}.`, ` Last list: ${from}.`) : ""
  const rows = (c.last_rows ?? 0).toLocaleString(tx("fr-FR", "en-GB"))
  const source = c.label ? tx(` de ${c.label}`, ` from ${c.label}`) : ""

  const words = {
    fresh: [tx(`Liste de stock ${from}`, `Stock list from ${from}`), tx(`${rows} lignes${source}`, `${rows} rows${source}`)],
    waiting: [tx("Pas encore de liste de stock", "No stock list yet"), tx("Le Connecteur est prêt.", "The Connector is ready.")],
    working: [tx("La nouvelle liste arrive", "Getting the new list"), tx("Environ 5 minutes. Vous pouvez quitter cette page.", "Takes about 5 minutes. You can leave this page.")],
    offline: [tx("L'ordinateur de la pharmacie ne répond pas", "The pharmacy computer does not answer"), tx("Vérifiez qu'il est allumé et connecté à internet.", "Check that it is on and has internet.") + last],
    failed: [
      tx("La nouvelle liste n'est pas arrivée", "The new list did not come"),
      (state.at !== "failed" || !state.code
        ? tx("Le Connecteur n'a pas dit pourquoi.", "The Connector did not say why.")
        : state.code === "connector_login_failed"
          ? tx("Le logiciel a refusé la connexion. Ouvrez le Connecteur sur l'ordinateur de la pharmacie et retapez le mot de passe.", "The software refused the sign-in. Open the Connector on the pharmacy computer and type the password again.")
          : problemText(state.code, tx) + (c.status === "held" ? tx(" Ouvrez Sites, puis Connecter mon logiciel.", " Open Sites, then Connect my software.") : "")) + last,
    ],
  }[state.at]

  const button =
    state.at === "offline" || (state.at === "failed" && !canRetry(c, state.code))
      ? null
      : state.at === "working"
        ? tx("En route", "On its way")
        : state.at === "failed"
          ? tx("Réessayer", "Try again")
          : tx("Recevoir la nouvelle liste", "Get new list")

  return (
    <section data-testid="stock-list" data-state={state.at} aria-label={tx("Liste de stock", "Stock list")} className="t-enter squircle rounded-[28px] border border-border bg-card p-5 text-card-foreground sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div role="status" className="min-w-0 flex-[1_1_16rem]">
          <p className="font-heading text-lg font-semibold leading-snug">{words[0]}</p>
          <p className="text-sm text-muted-foreground">{words[1]}</p>
        </div>
        {button && (
          <button type="button" data-testid="stock-list-get" disabled={busy || state.at === "working"} onClick={() => void ask()} className={BUTTON}>
            {button}
          </button>
        )}
      </div>
      {state.at === "working" && (
        <div aria-hidden="true" className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full w-1/3 animate-[sentria-indeterminate_1.8s_ease-in-out_infinite] rounded-full bg-foreground motion-reduce:w-full motion-reduce:animate-none motion-reduce:opacity-40" />
        </div>
      )}
      {problem && <p role="alert" className="mt-3 text-sm font-medium text-destructive">{problem}</p>}
    </section>
  )
}
