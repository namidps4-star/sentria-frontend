"use client"

import { useRef, useState } from "react"

import { ArrowLeft, ArrowUp, ArrowUpRight, Pencil, Trash2 } from "@/lib/icons"
import { useTx } from "@/lib/i18n"
import { dayName } from "@/lib/order-check"
import { cn } from "@/lib/utils"
import type { Finds } from "@/lib/wholesaler-finds"
import { cleanSite, siteName, type Wholesaler } from "@/lib/wholesalers"
import { ACTION, BIG, BLACK, FIELD, FLAT_LINK, SQUARE, Total } from "./cart-parts"
import { OrderPack } from "./order-pack"
import { RING } from "./order-row"
import { WholesalerFile } from "./wholesaler-file"

/** Products shown before "See all". */
const FEW = 4
const size = (name: string) => (name.length <= 9 ? "text-[52px]" : name.length <= 12 ? "text-[44px]" : name.length <= 18 ? "text-[30px]" : "text-[22px]")

/** One wholesaler: its name and its website, both typed in place, and what the pharmacy found there. */
export function WholesalerCard({ w, rank, finds, orders, onUp, onChange, onRemove, nameRef }: {
  w: Wholesaler
  /** Its place in the list, in words. Empty when it is the only one. */
  rank: string
  /** Null when nothing could be read, or the department has no order list. */
  finds: Finds[string] | null
  /** The department has an order list, so an order file is of use. */
  orders: boolean
  onUp?: () => void
  onChange: (next: Wholesaler) => void
  onRemove: () => void
  nameRef: (el: HTMLInputElement | null) => void
}) {
  const tx = useTx()
  const [site, setSite] = useState(w.site ? siteName(w.site) : "")
  const [wrong, setWrong] = useState(false)
  const [all, setAll] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const id = `site-${w.id}`
  const called = w.name || tx("ce grossiste", "this wholesaler")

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
  const items = finds?.items ?? []

  return (
    <li data-testid="wholesaler-row" className="flex min-w-0 flex-col border-l border-border pl-6">
      <label className="flex min-h-[3.75rem] cursor-text items-end gap-2">
        <span className="sr-only">{tx("Nom", "Name")}</span>
        <input ref={nameRef} data-testid="wholesaler-name" value={w.name} maxLength={80} autoComplete="off" spellCheck={false} placeholder={tx("Nom", "Name")} onChange={(e) => onChange({ ...w, name: e.target.value })} className={cn(BIG, "-ml-0.5 h-[3.75rem] w-full min-w-0 bg-transparent leading-none placeholder:text-muted-foreground", size(w.name), RING)} />
        <Pencil className="mb-3 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </label>
      <p className="mt-1 min-h-7 text-lg tracking-tight text-muted-foreground">{rank}</p>

      <label className="mt-4 block">
        <span className="sr-only">{tx("Site web", "Website")}</span>
        <input ref={field} data-testid="wholesaler-site" value={site} inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={300} placeholder={tx("Site web, ex. grossiste.com", "Website, e.g. wholesaler.com")} aria-invalid={wrong} aria-describedby={wrong ? id : undefined} onChange={(e) => type(e.target.value)} onBlur={leave} className={cn(FIELD, "h-12 w-full min-w-0 px-3.5 text-[15px]", RING)} />
      </label>
      {wrong && <p id={id} role="alert" className="mt-2 text-sm text-destructive">{tx("Ce lien ne marche pas. Copiez l'adresse depuis votre navigateur.", "This link does not work. Copy the address from your browser.")}</p>}

      {orders && <WholesalerFile name={called} site={w.site} file={w.file} onChange={(file) => onChange({ ...w, file })} />}

      {items.length > 0 && (
        <ul className="mt-2">
          {items.slice(0, all ? undefined : FEW).map((i) => (
            <li key={i.product} data-testid="wholesaler-find" className="flex items-center gap-3.5 border-b border-border py-3">
              <span className="h-16 w-16 shrink-0"><OrderPack name={i.product} /></span>
              <span className="min-w-0">
                <span className="block break-words text-[17px] font-medium leading-tight tracking-tight">{i.product}</span>
                <span className={cn("mt-1 block text-sm", i.has ? "text-muted-foreground" : "font-semibold")}>{i.has ? tx(`Trouvé le ${dayName(i.on, tx)}`, `Found ${dayName(i.on, tx)}`) : tx(`Pas trouvé le ${dayName(i.on, tx)}`, `Not found ${dayName(i.on, tx)}`)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {items.length > FEW && <button type="button" data-testid="wholesaler-all" aria-expanded={all} onClick={() => setAll(!all)} className={cn(FLAT_LINK, "mt-1 self-start")}>{all ? tx("Voir moins", "See fewer") : tx(`Voir tout (${items.length})`, `See all (${items.length})`)}</button>}

      <div className="mt-auto pt-7">
        {finds && <Total id="wholesaler-found" words={[tx("produits", finds.found === 1 ? "medicine" : "medicines"), tx("trouvés ici", "found here")]} n={finds.found} />}
        <div className="mt-5 flex gap-1.5">
          <button type="button" data-testid="wholesaler-remove" onClick={onRemove} aria-label={tx(`Retirer ${called}`, `Remove ${called}`)} title={tx("Retirer", "Remove")} className={SQUARE}><Trash2 className="h-5 w-5" aria-hidden="true" /></button>
          {onUp && (
            <button type="button" data-testid="wholesaler-up" onClick={onUp} aria-label={tx(`Essayer ${called} plus tôt`, `Try ${called} earlier`)} title={tx("Essayer plus tôt", "Try earlier")} className={SQUARE}>
              <ArrowUp className="h-5 w-5 @2xl:hidden" aria-hidden="true" />
              <ArrowLeft className="hidden h-5 w-5 @2xl:block" aria-hidden="true" />
            </button>
          )}
          {w.site ? (
            <a href={w.site} target="_blank" rel="noopener noreferrer" data-testid="wholesaler-open" aria-label={tx(`Ouvrir le site de ${called}`, `Open the site of ${called}`)} className={cn(ACTION, BLACK)}>
              {tx("Ouvrir", "Open")}
              <ArrowUpRight className="h-5 w-5 shrink-0" aria-hidden="true" />
            </a>
          ) : (
            <button type="button" data-testid="wholesaler-addsite" onClick={() => field.current?.focus()} aria-label={tx(`Ajouter le site de ${called}`, `Add the site of ${called}`)} className={cn(ACTION, "bg-muted")}>{tx("Ajouter son site", "Add its website")}</button>
          )}
        </div>
      </div>
    </li>
  )
}
