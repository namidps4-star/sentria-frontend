"use client"

import { useTx } from "@/lib/i18n"
import type { Place, Where } from "@/lib/order-sources"
import { cn } from "@/lib/utils"
import { RING } from "./order-row"

/** The step for what no wholesaler had. */
export const NOWHERE = "nowhere"

/** One wholesaler at a time: each with how many products to order there. */
export function PlaceSteps({ all, count, step, onStep }: { all: Place[]; count: (key: string) => number; step: string; onStep: (key: string) => void }) {
  const tx = useTx()
  const pill = (key: string, name: string) => (
    <button
      key={key}
      type="button"
      data-testid="order-place"
      aria-pressed={key === step}
      disabled={count(key) === 0}
      onClick={() => onStep(key)}
      className={cn(`inline-flex min-h-11 max-w-full items-center gap-2 rounded-full px-4 text-[15px] font-semibold disabled:text-muted-foreground ${RING}`, key === step ? "bg-brand text-brand-foreground" : "bg-muted")}
    >
      <span className="truncate">{name}</span> <span className="tabular-nums">{count(key)}</span>
    </button>
  )
  return (
    <div role="group" aria-label={tx("Où commander", "Where to order")} data-testid="order-places" className="mb-5">
      <p className="text-[15px] font-semibold">{tx("Commandez chez", "Order from")}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {all.map((p) => pill(p.key, p.name))}
        {count(NOWHERE) > 0 && pill(NOWHERE, tx("Introuvable", "Not found"))}
      </div>
    </div>
  )
}

/** Under a product: where to get it, where it was not, and the one tap that sends it to the next wholesaler. */
export function PlaceLine({ product, where, busy, onMissing, onAgain }: { product: string; where: Where; busy: boolean; onMissing: () => void; onAgain: () => void }) {
  const tx = useTx()
  const missing = where.notAt.map((p) => p.name).join(", ")
  const [words, label, act] = where.at
    ? [tx(`Pas chez ${where.at.name} ?`, `Not at ${where.at.name}?`), `${tx(`Pas chez ${where.at.name} ?`, `Not at ${where.at.name}?`)} ${product}`, onMissing]
    : [tx("Chercher à nouveau", "Look again"), `${tx("Chercher à nouveau", "Look again")} ${product}`, onAgain]
  return (
    <div className="flex flex-wrap items-center gap-x-3 pb-2 pl-12 pr-3">
      {where.known && where.at && (
        <span data-testid="order-tag" className="rounded-full bg-brand px-3 py-1 text-sm font-semibold text-brand-foreground">{tx(`À prendre chez ${where.at.name}`, `Get it from ${where.at.name}`)}</span>
      )}
      {missing && <span data-testid="order-notat" className="text-sm">{tx(`Pas trouvé chez ${missing}`, `Not found at ${missing}`)}</span>}
      <button type="button" data-testid="order-missing" disabled={busy} aria-label={label} onClick={act} className={`min-h-11 rounded-full px-2 text-sm font-bold underline underline-offset-4 hover:bg-muted disabled:opacity-50 ${RING} ml-auto`}>
        {words}
      </button>
    </div>
  )
}
