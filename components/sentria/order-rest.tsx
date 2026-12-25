"use client"

import { useTx } from "@/lib/i18n"
import { type Basket, boxes, dayName, type OnWay, type OrderReady } from "@/lib/order-check"
import { cn } from "@/lib/utils"
import { Cells, GRID, RING } from "./order-row"

const PILL = "justify-self-end whitespace-nowrap rounded-full px-3.5 py-1.5 text-[15px] font-bold tabular-nums"

/** What the pharmacy said it ordered, each with its undo. */
export function OrderedLines({ lines, busy, onBack }: { lines: OnWay[]; busy: boolean; onBack: (items: Basket) => void }) {
  const tx = useTx()
  return (
    <ul>
      {lines.map((line) => (
        <li key={line.product} data-testid="order-sent" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border px-3 py-2.5 last:border-b-0">
          <span className="min-w-0 break-words text-[15px] font-semibold">{line.product}</span>
          <span className="flex items-center gap-3 text-[15px] tabular-nums">
            {tx(`${boxes(line.ordered, tx)}, le ${dayName(line.ordered_on, tx)}`, `${boxes(line.ordered, tx)}, ${dayName(line.ordered_on, tx)}`)}
            <button type="button" disabled={busy} onClick={() => onBack([{ product: line.product, qty: 0 }])} aria-label={tx(`Annuler ${line.product}`, `Undo ${line.product}`)} className={`min-h-11 rounded-full px-3 text-sm font-bold underline underline-offset-4 hover:bg-muted disabled:opacity-50 ${RING}`}>
              {tx("Annuler", "Undo")}
            </button>
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Under the order: what is ordered already, and what needs no order. */
export function OrderRest({ check, busy, onBack }: { check: OrderReady; busy: boolean; onBack: (items: Basket) => void }) {
  const tx = useTx()
  const more = check.enough_count - check.enough.length
  return (
    <>
      {check.on_way.length > 0 && (
        <section data-testid="order-onway">
          <h3 className="font-heading text-xl font-semibold">{tx("Déjà commandés", "Already ordered")}</h3>
          <div className="mt-2"><OrderedLines lines={check.on_way} busy={busy} onBack={onBack} /></div>
        </section>
      )}

      {check.enough.length > 0 && (
        <section data-testid="order-enough">
          <h3 className="font-heading text-xl font-semibold">{tx("N'en commandez pas : vous en avez assez", "Skip these: you have enough")}</h3>
          <ul className="mt-2">
            {check.enough.map((line) => (
              <li key={line.product} className={cn(GRID, "border-b border-border px-3 py-3")}>
                <Cells line={line} />
                <span className={cn(PILL, "bg-muted")}>{boxes(0, tx)}</span>
              </li>
            ))}
          </ul>
          {more > 0 && <p className="px-3 pt-3 text-sm text-muted-foreground">{tx(`Et ${more} autres.`, `And ${more} more.`)}</p>}
        </section>
      )}

      {check.fix_count > 0 && (
        <section data-testid="order-fix">
          <h3 className="font-heading text-xl font-semibold">{tx("Corrigez d'abord le stock", "Fix the stock first")}</h3>
          <p className="mt-1 max-w-[62ch] text-[15px] leading-6">
            {tx("Votre logiciel dit moins que zéro. SentrIA ne peut pas dire combien commander : ", "Your software says less than zero. SentrIA cannot say how many to order: ")}
            <span className="font-semibold">{check.fix.join(", ")}</span>
            {check.fix_count > check.fix.length && tx(` et ${check.fix_count - check.fix.length} autres`, ` and ${check.fix_count - check.fix.length} more`)}.
          </p>
        </section>
      )}

      {(check.stopped_count ?? 0) > 0 && (
        <section data-testid="order-stopped">
          <h3 className="font-heading text-xl font-semibold">{tx("Pas vendus cette semaine", "Not sold this week")}</h3>
          <p className="mt-1 max-w-[62ch] text-[15px] leading-6">
            {tx("Ils se vendaient avant. N'en commandez pas pour l'instant : ", "They sold before. Do not order more for now: ")}
            <span className="font-semibold">{check.stopped?.join(", ")}</span>
            {(check.stopped_count ?? 0) > (check.stopped?.length ?? 0) && tx(` et ${check.stopped_count! - check.stopped!.length} autres`, ` and ${check.stopped_count! - check.stopped!.length} more`)}.
          </p>
        </section>
      )}

      {check.learning_count > 0 && (
        <p data-testid="order-learning-count" className="max-w-[62ch] text-sm leading-6 text-muted-foreground">
          {tx(
            `Pas de chiffre pour ${check.learning_count} produits : ils se vendent rarement, ou SentrIA les apprend encore. Décidez vous-même.`,
            `No number for ${check.learning_count} products: they sell rarely, or SentrIA is still learning them. You decide.`
          )}
        </p>
      )}
    </>
  )
}
