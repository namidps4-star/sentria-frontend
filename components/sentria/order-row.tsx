"use client"

import { useState } from "react"

import { useTx } from "@/lib/i18n"
import { TrendingDown, TrendingUp } from "@/lib/icons"
import { boxes, lasts, moved, reason, sells, type OrderLine, type ToOrder } from "@/lib/order-check"
import { cn } from "@/lib/utils"

export const RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
export const GRID = "grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 md:grid-cols-[minmax(0,1fr)_2.75rem_7.75rem_6.5rem_6.25rem]"

/** One product. On a phone the numbers go under the name. */
export function Cells({ line }: { line: OrderLine }) {
  const tx = useTx()
  const change = moved(line.why, tx)
  const Trend = line.why?.way === "up" ? TrendingUp : TrendingDown
  return (
    <>
      <span className="min-w-0">
        <span className="block break-words text-[15px] font-semibold leading-snug">{line.product}</span>
        <span className="block text-sm opacity-70 md:hidden">
          {tx(`Reste ${line.left} · ${sells(line.per_day, tx)}`, `${line.left} left · ${sells(line.per_day, tx)}`)}
        </span>
        {change && (
          <span data-testid="order-change" className="mt-0.5 flex items-start gap-1.5 text-sm leading-5">
            <Trend className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {change}
          </span>
        )}
      </span>
      <span className="hidden text-[15px] tabular-nums md:block">{line.left}</span>
      <span className="hidden text-sm md:block">{sells(line.per_day, tx)}</span>
      <span className="hidden text-sm md:block">{lasts(line, tx)}</span>
    </>
  )
}

/** One product of the order: in or out, how many boxes, and the sum behind the number when its name is tapped. */
export function OrderRow({ line, cover, on, qty, onToggle, onQty, children }: { line: ToOrder; cover: number; on: boolean; qty: string; onToggle: () => void; onQty: (qty: string) => void; children?: React.ReactNode }) {
  const tx = useTx()
  const [open, setOpen] = useState(false)
  return (
    <li data-testid="order-line" className={cn("border-b border-border", !on && "text-muted-foreground")}>
      <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-x-1 pr-3">
        <label className="grid h-11 w-11 cursor-pointer place-items-center">
          <input type="checkbox" checked={on} onChange={onToggle} aria-label={tx(`Commander ${line.product}`, `Order ${line.product}`)} className={`h-5 w-5 accent-[var(--ink)] dark:accent-[var(--brand)] ${RING}`} />
        </label>
        <button type="button" data-testid="order-why-open" aria-expanded={open} onClick={() => setOpen(!open)} className={cn(GRID, "min-h-14 grid-cols-1 rounded-2xl py-2.5 text-left hover:bg-muted md:grid-cols-[minmax(0,1fr)_2.75rem_7.75rem_6.5rem]", RING)}>
          <Cells line={line} />
        </button>
        <input
          data-testid="order-qty"
          inputMode="numeric"
          autoComplete="off"
          value={qty}
          disabled={!on}
          aria-label={tx(`Boîtes de ${line.product}`, `Boxes of ${line.product}`)}
          onChange={(e) => onQty(e.target.value.replace(/\D/g, "").slice(0, 5))}
          className={cn(`h-11 w-[4.5rem] rounded-full text-center text-base font-bold tabular-nums ${RING}`, on ? "bg-brand text-brand-foreground" : "bg-muted")}
        />
      </div>
      {open && (
        <p data-testid="order-why" className="pb-4 pl-12 pr-3 text-[15px] leading-6 text-foreground">
          {tx(
            `Se vend ${sells(line.per_day, tx)}. Pour ${cover} jours, il faut ${line.need}. Vous avez ${line.left}. `,
            `Sells ${sells(line.per_day, tx)}. For ${cover} days you need ${line.need}. You have ${line.left}. `
          )}
          <strong>{tx(`${line.need} moins ${line.left} = ${boxes(line.order, tx)}.`, `${line.need} minus ${line.left} = ${boxes(line.order, tx)}.`)}</strong> {reason(line, cover, tx)}
        </p>
      )}
      {children}
    </li>
  )
}
