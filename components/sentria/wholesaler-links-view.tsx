"use client"

import { useEffect, useRef, useState } from "react"

import { ArrowUp, ArrowUpRight, Plus, Trash2 } from "@/lib/icons"
import { activityLabel } from "@/lib/activities"
import { useTx } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { MAX_WHOLESALERS, cleanSite, defaultWholesalerDepartment, moveItem, newWholesaler, readWholesalers, siteName, wholesalerDepartments, writeWholesalers, type Wholesaler } from "@/lib/wholesalers"

const RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
const INPUT = `h-12 w-full min-w-0 rounded-full border border-input bg-background px-4 text-[15px] ${RING}`

function Row({ w, first, onUp, onChange, onRemove, nameRef }: { w: Wholesaler; /** First of several: no arrow, but its place is kept so the fields line up. */ first: boolean; onUp?: () => void; onChange: (next: Wholesaler) => void; onRemove: () => void; nameRef: (el: HTMLInputElement | null) => void }) {
  const tx = useTx()
  const [site, setSite] = useState(w.site ? siteName(w.site) : "")
  const [wrong, setWrong] = useState(false)
  const id = `site-${w.id}`

  // Saved while typing: closing the page a moment later must not lose it. The mistake is only said on leaving the field.
  const type = (text: string) => {
    setSite(text)
    setWrong(false)
    const clean = cleanSite(text)
    if (clean !== w.site) onChange({ ...w, site: clean })
  }
  const leave = () => {
    const clean = cleanSite(site)
    setWrong(Boolean(site.trim()) && !clean)
    if (clean) setSite(siteName(clean))
  }

  return (
    <li data-testid="wholesaler-row" className="border-b border-border py-5">
      <div className="grid items-end gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]">
        <label className="block text-sm font-semibold">
          {tx("Nom", "Name")}
          <input ref={nameRef} data-testid="wholesaler-name" value={w.name} maxLength={80} autoComplete="off" onChange={(e) => onChange({ ...w, name: e.target.value })} className={cn(INPUT, "mt-1.5 font-normal")} />
        </label>
        <label className="block text-sm font-semibold">
          {tx("Site web", "Website")}
          <input data-testid="wholesaler-site" value={site} inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={300} placeholder={tx("ex. grossiste.com", "e.g. wholesaler.com")} aria-invalid={wrong} aria-describedby={wrong ? id : undefined} onChange={(e) => type(e.target.value)} onBlur={leave} className={cn(INPUT, "mt-1.5 font-normal", wrong && "border-destructive")} />
        </label>
        <div className="flex items-center gap-1">
          {w.site && (
            <a href={w.site} target="_blank" rel="noopener noreferrer" data-testid="wholesaler-open" aria-label={tx(`Ouvrir le site de ${w.name || "ce grossiste"}`, `Open the site of ${w.name || "this wholesaler"}`)} className={`inline-flex min-h-12 items-center gap-1.5 rounded-full px-4 text-[15px] font-semibold hover:bg-muted ${RING}`}>
              {tx("Ouvrir", "Open")}
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
          {first && <span aria-hidden="true" className="hidden w-12 sm:block" />}
          {onUp && (
            <button type="button" data-testid="wholesaler-up" onClick={onUp} aria-label={tx(`Essayer ${w.name || "ce grossiste"} plus tôt`, `Try ${w.name || "this wholesaler"} earlier`)} className={`grid h-12 w-12 place-items-center rounded-full hover:bg-muted ${RING}`}>
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <button type="button" data-testid="wholesaler-remove" onClick={onRemove} aria-label={tx(`Retirer ${w.name || "ce grossiste"}`, `Remove ${w.name || "this wholesaler"}`)} className={`grid h-12 w-12 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground ${RING}`}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      {wrong && <p id={id} role="alert" className="mt-2 text-sm text-destructive">{tx("Ce lien ne marche pas. Copiez l'adresse depuis votre navigateur.", "This link does not work. Copy the address from your browser.")}</p>}
    </li>
  )
}

/** The wholesalers a pharmacy orders from: a name and a website. SentrIA opens the site, and never asks for its password. */
export function WholesalerLinksView() {
  const tx = useTx()
  const [department, setDepartment] = useState<string | null>(null)
  const [departments, setDepartments] = useState<string[]>([])
  const [list, setList] = useState<Wholesaler[]>([])
  const [removed, setRemoved] = useState<{ w: Wholesaler; at: number } | null>(null)
  const added = useRef<string | null>(null)

  // The list is in the browser: read after the first render, so the server and the browser draw the same page.
  useEffect(() => {
    const first = defaultWholesalerDepartment()
    setDepartments(wholesalerDepartments())
    setDepartment(first)
    setList(readWholesalers(first))
  }, [])

  const commit = (next: Wholesaler[]) => {
    setList(next)
    if (department) writeWholesalers(department, next)
  }
  const add = () => {
    const w = newWholesaler()
    added.current = w.id
    setRemoved(null)
    commit([...list, w])
  }

  return (
    <section data-testid="wholesalers-card" className="squircle rounded-[32px] border border-border bg-card p-5 text-card-foreground sm:p-7">
      <h2 className="font-heading text-2xl font-semibold leading-tight">{tx("Où vous commandez", "Where you order")}</h2>
      <p className="mt-2 max-w-[62ch] text-[15px] leading-6">
        {tx(
          "Ajoutez le site de chaque grossiste. Dans À commander, un bouton l'ouvre pour vérifier le stock. SentrIA ne demande jamais votre mot de passe.",
          "Add each wholesaler's website. In What to order, one button opens it so you can check the stock. SentrIA never asks for your password."
        )}
      </p>

      {list.length > 1 && (
        <p data-testid="wholesaler-order" className="mt-2 max-w-[62ch] text-[15px] font-semibold leading-6">
          {tx("SentrIA commence par le premier. Un produit qu'il n'a pas passe au suivant.", "SentrIA starts with the first. A product it does not have goes to the next.")}
        </p>
      )}

      {departments.length > 1 && (
        <div role="group" aria-label={tx("Département", "Department")} data-testid="wholesaler-departments" className="mt-5 flex flex-wrap gap-2">
          {departments.map((id) => (
            <button key={id} type="button" data-testid="wholesaler-department" aria-pressed={id === department} onClick={() => { setDepartment(id); setList(readWholesalers(id)); setRemoved(null) }} className={cn(`min-h-11 rounded-full px-4 text-sm font-semibold ${RING}`, id === department ? "bg-brand text-brand-foreground" : "bg-muted")}>
              {activityLabel("health", id, tx) ?? id}
            </button>
          ))}
        </div>
      )}

      {list.length > 0 && (
        <ul className="mt-4 border-t border-border">
          {list.map((w, i) => (
            <Row
              key={w.id}
              w={w}
              first={i === 0 && list.length > 1}
              onUp={i > 0 ? () => commit(moveItem(list, i, i - 1)) : undefined}
              nameRef={(el) => {
                if (el && added.current === w.id) { added.current = null; el.focus() }
              }}
              onChange={(next) => commit(list.map((x) => (x.id === w.id ? next : x)))}
              onRemove={() => { setRemoved({ w, at: list.indexOf(w) }); commit(list.filter((x) => x.id !== w.id)) }}
            />
          ))}
        </ul>
      )}

      {removed && (
        <p role="status" className="mt-4 text-[15px]">
          {tx(`${removed.w.name || "Grossiste"} retiré.`, `${removed.w.name || "Wholesaler"} removed.`)}{" "}
          <button type="button" data-testid="wholesaler-undo" onClick={() => { commit([...list.slice(0, removed.at), removed.w, ...list.slice(removed.at)]); setRemoved(null) }} className={`min-h-11 rounded-full px-2 font-bold underline underline-offset-4 ${RING}`}>{tx("Annuler", "Undo")}</button>
        </p>
      )}

      {list.length < MAX_WHOLESALERS && (
        <button type="button" data-testid="wholesaler-add" onClick={add} className={`mt-6 inline-flex min-h-12 items-center gap-2 rounded-full bg-brand px-5 text-[15px] font-bold text-brand-foreground hover:opacity-90 ${RING}`}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {tx("Ajouter un grossiste", "Add a wholesaler")}
        </button>
      )}
    </section>
  )
}
