"use client"

import { ArrowUpRight, Check, Copy, Download } from "@/lib/icons"
import { useTx } from "@/lib/i18n"
import { type Basket, dayName, type OnWay, type ToOrder } from "@/lib/order-check"
import type { Place, Where } from "@/lib/order-sources"
import { cn } from "@/lib/utils"
import { useTake } from "./order-basket"
import { OrderPack } from "./order-pack"
import { RING } from "./order-row"

const CHIP = `inline-flex min-h-11 items-center bg-muted px-3 text-sm font-semibold hover:opacity-80 disabled:opacity-50 ${RING}`
const SQUARE = `grid h-14 w-14 shrink-0 place-items-center bg-muted hover:opacity-80 disabled:opacity-50 ${RING}`
const MAIN = `flex min-h-14 min-w-0 flex-1 items-center justify-center gap-2 px-3 py-2 text-center text-lg font-semibold leading-tight tracking-tight hover:opacity-90 disabled:opacity-50 ${RING}`
const BIG = "font-heading font-normal tracking-[-0.055em]"

/** One product of a cart: its pack, its name, how many boxes, and what can be done with it. */
export function CartLine({ product, qty, where, chip, box, sent }: {
  product: string
  qty: number
  where?: Where
  chip?: { words: string; onClick: () => void; busy: boolean }
  box?: { on: boolean; onToggle: () => void }
  sent?: boolean
}) {
  const tx = useTx()
  const missing = where?.notAt.map((p) => p.name).join(", ")
  return (
    <li data-testid={sent ? "cart-sent" : "cart-line"} className="grid grid-cols-[5.25rem_minmax(0,1fr)_auto] gap-x-3.5 border-b border-border py-4">
      <span className="h-[5.25rem] w-[5.25rem]"><OrderPack name={product} /></span>
      <span className="flex min-w-0 flex-col items-start gap-1.5">
        <span className="max-w-full break-words text-[17px] font-medium leading-tight tracking-tight">{product}</span>
        {where?.known && where.at && <span data-testid="cart-tag" className="bg-brand px-1.5 py-0.5 text-[13px] font-semibold leading-snug text-brand-foreground">{tx(`À prendre chez ${where.at.name}`, `Get it from ${where.at.name}`)}</span>}
        {missing && <span data-testid="cart-notat" className="text-sm">{tx(`Pas trouvé chez ${missing}`, `Not found at ${missing}`)}</span>}
        {chip && <button type="button" data-testid="cart-chip" disabled={chip.busy} aria-label={`${chip.words} ${product}`} onClick={chip.onClick} className={cn(CHIP, "mt-auto")}>{chip.words}</button>}
      </span>
      <span className="flex flex-col items-end justify-between">
        <span data-testid="cart-qty" className={cn("text-2xl font-semibold leading-none tracking-tight", box && !box.on && "text-muted-foreground")}>
          {qty}
          <span className="sr-only"> {tx("boîtes", "boxes")}</span>
        </span>
        {box && (
          <label className="relative grid h-11 w-11 cursor-pointer place-items-center bg-muted">
            <input type="checkbox" checked={box.on} onChange={box.onToggle} aria-label={tx(`Commander ${product}`, `Order ${product}`)} className={`peer absolute inset-0 h-full w-full cursor-pointer appearance-none ${RING}`} />
            <span aria-hidden="true" className="pointer-events-none h-[18px] w-[18px] border-2 border-foreground peer-checked:bg-foreground" />
          </label>
        )}
      </span>
    </li>
  )
}

type Props = {
  place: Place
  /** To order there, ticked or not. `basket` is the ticked ones. */
  lines: { line: ToOrder; qty: number; on: boolean; where: Where }[]
  basket: Basket
  /** Ordered there and not in stock yet. */
  sent: OnWay[]
  /** "Order" was tapped: the next step is to say it is done. */
  opened: boolean
  busy: boolean
  onOpen: () => void
  onOrdered: () => void
  onBack: (items: Basket) => void
  onMissing: (line: ToOrder) => void
  onToggle: (product: string) => void
  onAddSite: () => void
}

/** The cart for one wholesaler. "Order" opens its site (or copies the list when it has none), then the same button says
 *  "I ordered it". SentrIA sends nothing. */
export function OrderCart({ place, lines, basket, sent, opened, busy, onOpen, onOrdered, onBack, onMissing, onToggle, onAddSite }: Props) {
  const tx = useTx()
  const { said, copy, download } = useTake(basket, place.name)
  const none = basket.length === 0
  const done = lines.length === 0
  const total = done ? sent.reduce((sum, l) => sum + l.ordered, 0) : basket.reduce((sum, l) => sum + l.qty, 0)
  const days = [...new Set(sent.map((l) => l.ordered_on))]
  const day = days.length === 1 ? tx(`Commandé le ${dayName(days[0], tx)}`, `Ordered ${dayName(days[0], tx)}`) : tx("Déjà commandés", "Already ordered")
  const undo = (items: OnWay[]) => onBack(items.map((l) => ({ product: l.product, qty: 0 })))
  const order = <>{tx("Commander", "Order")}<ArrowUpRight className="h-5 w-5 shrink-0" aria-hidden="true" /></>
  const black = cn(MAIN, "bg-foreground text-background")

  return (
    <section data-testid="order-cart" aria-label={place.name} className="flex min-w-0 flex-col border-l border-border pl-6">
      <h3 className={cn(BIG, "-ml-0.5 flex min-h-[3.25rem] items-end", place.name.length > 9 ? "text-[44px]" : "text-[52px]", "leading-none")}><span className="min-w-0 break-words">{place.name}</span></h3>
      <p className="mt-2 text-lg tracking-tight text-muted-foreground">{done ? day : tx(`(${lines.length}) produit${lines.length > 1 ? "s" : ""}`, `(${lines.length}) medicine${lines.length === 1 ? "" : "s"}`)}</p>

      <ul className="mt-2">
        {lines.map(({ line, qty, on, where }) => (
          <CartLine key={line.product} product={line.product} qty={qty} where={where} chip={{ words: tx("Pas ici", "Not here"), onClick: () => onMissing(line), busy }} box={{ on, onToggle: () => onToggle(line.product) }} />
        ))}
      </ul>
      {!done && sent.length > 0 && <p className="mt-6 text-[15px] font-semibold">{day}</p>}
      {sent.length > 0 && (
        <ul>
          {sent.map((line) => (
            <CartLine key={line.product} sent product={line.product} qty={line.ordered} chip={done && days.length === 1 ? undefined : { words: tx("Annuler", "Undo"), onClick: () => undo([line]), busy }} />
          ))}
        </ul>
      )}

      <div className="mt-auto pt-7">
        <div className="flex items-end justify-between gap-3">
          <span className="text-[17px] leading-tight tracking-tight text-muted-foreground">
            {tx("boîtes", "boxes")}
            <br />
            {done ? tx("commandées", "ordered") : tx("à commander", "to order")}
          </span>
          <span data-testid="cart-total" className={cn(BIG, "text-7xl leading-[0.82]")}>{total}</span>
        </div>
        <div className="mt-5 flex gap-1.5">
          {!done && (
            <>
              <button type="button" data-testid="cart-copy" disabled={none} onClick={() => void copy()} aria-label={tx(`Copier la liste de ${place.name}`, `Copy the ${place.name} list`)} title={tx("Copier la liste", "Copy the list")} className={SQUARE}><Copy className="h-5 w-5" aria-hidden="true" /></button>
              <button type="button" data-testid="cart-download" disabled={none} onClick={download} aria-label={tx(`Télécharger la liste de ${place.name}`, `Download the ${place.name} list`)} title={tx("Télécharger la liste", "Download the list")} className={SQUARE}><Download className="h-5 w-5" aria-hidden="true" /></button>
            </>
          )}
          {done && days.length === 1 && (
            <button type="button" data-testid="cart-undo" disabled={busy} onClick={() => undo(sent)} aria-label={tx(`Annuler la commande chez ${place.name}`, `Undo the order from ${place.name}`)} className={cn(MAIN, "bg-muted")}>{tx("Annuler", "Undo")}</button>
          )}
          {!done && opened && (
            <button type="button" data-testid="cart-done" autoFocus disabled={busy || none} onClick={onOrdered} aria-label={tx(`C'est commandé chez ${place.name}`, `I ordered it from ${place.name}`)} className={cn(MAIN, "bg-brand text-brand-foreground")}>
              {tx("C'est commandé", "I ordered it")}
              <Check className="h-5 w-5 shrink-0" aria-hidden="true" />
            </button>
          )}
          {!done && !opened && place.site && !none && (
            <a href={place.site} target="_blank" rel="noopener noreferrer" data-testid="cart-order" onClick={onOpen} aria-label={tx(`Commander chez ${place.name}, ouvre son site`, `Order from ${place.name}, opens its site`)} className={black}>{order}</a>
          )}
          {!done && !opened && (!place.site || none) && (
            <button type="button" data-testid="cart-order" disabled={none} onClick={() => { void copy(); onOpen() }} aria-label={tx(`Commander chez ${place.name}, copie la liste`, `Order from ${place.name}, copies the list`)} className={black}>{order}</button>
          )}
        </div>
        {/* Always one line high, so the buttons of the carts stay level. */}
        <div className="mt-1 flex min-h-11 flex-wrap items-center gap-x-4">
          <p role="status" className="text-sm empty:hidden">{said}</p>
          {!done && opened && place.site && (
            <a href={place.site} target="_blank" rel="noopener noreferrer" data-testid="cart-reopen" className={`inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4 ${RING}`}>{tx(`Rouvrir le site de ${place.name}`, `Open the ${place.name} site again`)}</a>
          )}
          {!done && !place.site && (
            <button type="button" onClick={onAddSite} className={`min-h-11 text-left text-sm font-semibold underline underline-offset-4 ${RING}`}>{tx("Ajouter son site", "Add its website")}</button>
          )}
        </div>
      </div>
    </section>
  )
}
