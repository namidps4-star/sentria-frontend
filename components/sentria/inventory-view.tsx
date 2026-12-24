"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { useTx } from "@/lib/i18n"
import { ArrowLeft, ArrowRight } from "@/lib/icons"
import { dayName } from "@/lib/order-check"
import { boxCount, dropCount, fetchCounts, problemWords, startCount, writeKept, type Count, type Counts } from "@/lib/rfid"
import { RING } from "./order-row"
import { TagCount } from "./tag-count"
import { TagLink } from "./tag-link"
import { LINK } from "./tag-reader-box"
import { TagResult } from "./tag-result"
import type { ViewKey } from "./types"

/* The stock count with a radio reader (PH-RFID): put a label on each box once, then count a shelf by pointing at it. */

export const MAIN = `inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-brand px-6 text-[15px] font-bold text-brand-foreground transition-opacity hover:opacity-90 disabled:opacity-50 ${RING}`

type Page = { name: "home" } | { name: "link" } | { name: "count"; count: Count } | { name: "result"; count: string }

export const today = () => new Date().toISOString().slice(0, 10)

export function InventoryView({ onNavigate }: { onNavigate: (view: ViewKey) => void }) {
  const tx = useTx()
  const [page, setPage] = useState<Page>({ name: "home" })
  const [counts, setCounts] = useState<Counts | { problem: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sure, setSure] = useState(false)
  const latest = useRef(0)

  const load = useCallback(async () => {
    const mine = ++latest.current
    const answer = await fetchCounts()
    if (mine === latest.current) setCounts(answer.ok ? answer.body : { problem: answer.code })
  }, [])
  useEffect(() => { if (page.name === "home") void load() }, [page.name, load])

  const home = () => { setError(null); setSure(false); setPage({ name: "home" }) }
  const begin = async () => {
    setBusy(true)
    setError(null)
    const answer = await startCount()
    setBusy(false)
    if (answer.ok) setPage({ name: "count", count: answer.body })
    else setError(answer.code)
  }
  const throwAway = async (count: Count) => {
    setBusy(true)
    const answer = await dropCount(count.id)
    setBusy(false)
    if (!answer.ok && answer.code !== "count_unknown") return setError(answer.code)
    writeKept(count.id, null)
    setSure(false)
    await load()
  }

  const say = (title: string, text: string, action: React.ReactNode, id: string) => (
    <div data-testid={id} className="max-w-[62ch]">
      <h2 className="font-heading text-2xl font-semibold leading-tight">{title}</h2>
      <p className="mt-2 text-[15px] leading-6">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )

  let body: React.ReactNode
  if (page.name === "link") body = <TagLink />
  else if (page.name === "count") body = <TagCount count={page.count} onResult={() => setPage({ name: "result", count: page.count.id })} />
  else if (page.name === "result") body = <TagResult key={page.count} id={page.count} onBack={(count) => setPage({ name: "count", count })} />
  else if (counts === null) body = <p role="status" className="text-[15px] text-muted-foreground">{tx("Un instant…", "One moment…")}</p>
  else if ("problem" in counts)
    body = say(
      counts.problem === "plan_required" ? tx("Inventaire au lecteur", "Count with a reader") : tx("La page n'a pas pu être chargée", "The page could not be loaded"),
      problemWords(counts.problem, tx),
      counts.problem === "plan_required"
        ? <button type="button" className={MAIN} onClick={() => onNavigate("pricing")}>{tx("Voir les offres", "See the plans")}</button>
        : <button type="button" className={MAIN} onClick={() => void load()}>{tx("Réessayer", "Try again")}</button>,
      "inventory-problem"
    )
  else if (!counts.persisted)
    body = say(tx("Bientôt ici", "Soon here"), tx("L'inventaire au lecteur n'est pas encore activé sur votre compte.", "The count with a reader is not switched on for your account yet."), null, "inventory-off")
  else if (!counts.list_products && !counts.open)
    body = say(
      tx("Il manque la liste de stock", "The stock list is missing"),
      tx("SentrIA compare le rayon avec la liste de votre logiciel. Envoyez-la d'abord.", "SentrIA compares the shelf with the list of your software. Send it first."),
      <button type="button" className={MAIN} onClick={() => onNavigate("dashboard")}>{tx("Envoyer ma liste", "Send my list")}</button>,
      "inventory-nolist"
    )
  else {
    const old = !!counts.list_date && counts.list_date < today()
    const open = counts.open
    body = (
      <div data-testid="inventory-home">
        <div className="grid gap-x-10 gap-y-9 md:grid-cols-2">
          <section>
            <h2 className="font-heading text-2xl font-semibold leading-tight">{tx("Étiqueter", "Label")}</h2>
            <p className="mt-2 max-w-[46ch] text-[15px] leading-6">{tx("Une étiquette par boîte, une seule fois. SentrIA retient quel numéro est sur quel produit.", "One label per box, one time only. SentrIA remembers which number is on which product.")}</p>
            <button type="button" data-testid="go-link" onClick={() => setPage({ name: "link" })} className={`mt-5 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-foreground px-6 text-[15px] font-bold text-background hover:opacity-90 ${RING}`}>
              {tx("Étiqueter des boîtes", "Label boxes")}
            </button>
          </section>
          <section>
            <h2 className="font-heading text-2xl font-semibold leading-tight">{tx("Compter", "Count")}</h2>
            {open ? (
              <>
                <p data-testid="count-open" className="mt-2 max-w-[46ch] text-[15px] leading-6">
                  {tx(`Un inventaire est en cours depuis le ${dayName(open.created_at.slice(0, 10), tx)} : ${open.read ?? 0} étiquettes lues.`, `A count is under way since ${dayName(open.created_at.slice(0, 10), tx)}: ${open.read ?? 0} labels read.`)}
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
                  <button type="button" data-testid="count-resume" disabled={busy} onClick={() => setPage({ name: "count", count: open })} className={MAIN}>{tx("Reprendre", "Go on")}<ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
                  {sure
                    ? <button type="button" data-testid="count-drop-sure" disabled={busy} onClick={() => void throwAway(open)} className={`${LINK} text-destructive`}>{tx("Oui, supprimer cet inventaire", "Yes, delete this count")}</button>
                    : <button type="button" data-testid="count-drop" disabled={busy} onClick={() => setSure(true)} className={LINK}>{tx("Supprimer", "Delete")}</button>}
                </div>
              </>
            ) : (
              <>
                <p className="mt-2 max-w-[46ch] text-[15px] leading-6">{tx("Arrêtez de vendre, prenez une liste du jour, puis visez chaque rayon.", "Stop selling, take today's list, then point at each shelf.")}</p>
                <p data-testid="list-day" data-old={old} className={old ? "mt-3 max-w-[46ch] rounded-2xl bg-[var(--tag-watch-bg)] px-4 py-3 text-sm font-medium text-[var(--tag-watch-fg)]" : "mt-3 text-sm text-muted-foreground"}>
                  {counts.list_date && (old
                    ? tx(`Votre liste date du ${dayName(counts.list_date, tx)}. Les ventes faites depuis sembleront être des erreurs.`, `Your list is from ${dayName(counts.list_date, tx)}. What was sold since will look like mistakes.`)
                    : tx(`Liste d'aujourd'hui : ${counts.list_products} produits.`, `Today's list: ${counts.list_products} products.`))}
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
                  {old && <button type="button" onClick={() => onNavigate("dashboard")} className={MAIN}>{tx("Prendre une nouvelle liste", "Get a new list")}</button>}
                  <button type="button" data-testid="count-begin" disabled={busy} onClick={() => void begin()} className={old ? LINK : MAIN}>{old ? tx("Compter quand même", "Count anyway") : tx("Commencer l'inventaire", "Start the count")}</button>
                </div>
              </>
            )}
          </section>
        </div>
        {counts.closed.length > 0 && (
          <section className="mt-10" data-testid="count-past">
            <h3 className="font-heading text-xl font-semibold">{tx("Inventaires terminés", "Finished counts")}</h3>
            <ul className="mt-2">
              {counts.closed.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 border-t border-border py-1.5 text-[15px]">
                  <span className="tabular-nums">
                    <strong>{dayName((c.closed_at ?? c.created_at).slice(0, 10), tx)}</strong>
                    {c.summary && <span className="text-muted-foreground"> · {boxCount(c.summary.boxes, tx)}, {tx(`${c.summary.to_see} à revoir`, `${c.summary.to_see} to check`)}</span>}
                  </span>
                  <button type="button" data-testid="count-see" onClick={() => setPage({ name: "result", count: c.id })} className={LINK}>{tx("Voir", "See")}</button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    )
  }

  return (
    <section data-testid="inventory" className="squircle rounded-[32px] border border-border bg-card p-5 text-card-foreground sm:p-7">
      {page.name !== "home" && (
        <button type="button" data-testid="inventory-back" onClick={home} className={`${LINK} mb-3 inline-flex items-center gap-1.5 text-sm`}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {tx("Inventaire", "Stock count")}
        </button>
      )}
      {error && <p role="alert" data-testid="inventory-error" className="mb-5 rounded-2xl bg-[var(--tag-critical-bg)] px-4 py-3 text-sm font-medium text-[var(--tag-critical-fg)]">{problemWords(error, tx)}</p>}
      {body}
    </section>
  )
}
