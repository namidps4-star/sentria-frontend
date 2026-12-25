"use client"

import { useEffect, useMemo, useState } from "react"

import { useTx } from "@/lib/i18n"
import { Check } from "@/lib/icons"
import type { Item, Ticks } from "@/lib/receiving"
import { byWorst, hasLot, shortWhy } from "@/lib/receiving-words"
import { cn } from "@/lib/utils"
import { ACTION, BIG, Figure, LIME, Tag } from "./cart-parts"
import { OrderPack } from "./order-pack"
import { Money, type OnTick } from "./receiving-list"

/** One row at a time, the worst first. E ticks it, S skips it. */
export function ReceivingFocus({ items, ticks, onTick }: { items: Item[]; ticks: Ticks; onTick: OnTick }) {
  const tx = useTx()
  const queue = useMemo(() => items.filter((i) => !ticks[i.id]).sort(byWorst), [items, ticks])
  const [skipped, setSkipped] = useState(0)
  const current = queue.length ? queue[skipped % queue.length] : null
  const next = queue.length > 1 ? queue[(skipped + 1) % queue.length] : null

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (!current || e.metaKey || e.ctrlKey || e.altKey || (el && /^(input|textarea|select)$/i.test(el.tagName))) return
      if (e.key.toLowerCase() === "e") onTick(current.id)
      if (e.key.toLowerCase() === "s") setSkipped((n) => n + 1)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [current, onTick])

  if (!current) {
    return (
      <div data-testid="receiving-all-done" className="border-t border-border pt-7">
        <span className={cn("grid h-14 w-14 place-items-center", LIME)}><Check className="h-6 w-6" aria-hidden="true" /></span>
        <h3 className={cn(BIG, "mt-5 text-4xl leading-none")}>{tx("Tout est vérifié", "Everything is checked")}</h3>
        <p className="mt-2 text-[15px]">{tx("Téléchargez la liste pour vos dossiers.", "Download the list for your records.")}</p>
      </div>
    )
  }

  const key = "border border-current px-1.5 text-xs"
  return (
    <article data-testid="receiving-focus" className="border-t border-border pt-6">
      <div className="flex flex-wrap items-center gap-x-7 gap-y-4">
        <span className="h-36 w-36 shrink-0"><OrderPack name={current.product} /></span>
        <div className="flex min-w-0 flex-1 basis-64 flex-col items-start gap-3">
          <h3 className={cn(BIG, "max-w-full break-words text-4xl leading-none")}>{current.product}</h3>
          <Tag tone={current.flag === "expired" ? "red" : "lime"}>{shortWhy(current, tx)}</Tag>
        </div>
      </div>
      <p className="mt-5 max-w-[58ch] text-base leading-7">{current.action}</p>
      <div className="mt-6 flex flex-wrap gap-x-12 gap-y-4">
        <Figure name={hasLot(current) ? `Lot ${current.batch}` : tx("Sans lot", "No lot")}>{current.flag === "conflict" ? (current.dates ?? []).join(tx(" ou ", " or ")) : current.expiry || tx("Sans date", "No date")}</Figure>
        <Money item={current} className="self-end text-[22px] font-semibold leading-none tracking-tight" />
      </div>
      <div className="mt-8 flex max-w-xl flex-wrap gap-1.5">
        <button type="button" data-testid="receiving-focus-skip" onClick={() => setSkipped((n) => n + 1)} disabled={queue.length < 2} className={cn(ACTION, "max-w-40 bg-muted")}>{tx("Passer", "Skip")}<kbd className={key}>S</kbd></button>
        <button type="button" data-testid="receiving-focus-done" onClick={() => onTick(current.id)} className={cn(ACTION, LIME)}>{current.flag === "expired" ? tx("Mis de côté, fait", "Set aside, done") : tx("Vérifié, fait", "Checked, done")}<kbd className={key}>E</kbd></button>
      </div>
      <p className="mt-4 text-sm text-muted-foreground">{next ? tx(`Suivant : ${next.product}`, `Next: ${next.product}`) : tx("C'est le dernier.", "This is the last one.")}</p>
    </article>
  )
}
