"use client"

import { useState } from "react"

import { francs, money, stepOf, waitingFor, type Deal, type Step } from "@/lib/buyback-example"
import { useTx, type Tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { ACTION, BIG, BLACK, CartPage, CHIP, Facts, LIME, Tag } from "./cart-parts"
import { OrderPack } from "./order-pack"
import { RING } from "./order-row"

const word = (step: Step, tx: Tx) =>
  ({ found: "", asked: tx("Demandé", "Asked"), refused: tx("Refusé", "Refused"), ready: tx("Deux oui : à passer prendre", "Two yeses: pick up"), delivered: tx("Livré", "Delivered") })[step]

type Props = {
  deals: Deal[]
  onAsk: (id: string) => void
  onDelivered: (id: string) => void
  onPharmacy: () => void
  onReset: () => void
}

/** What the wholesaler would see: the boxes to buy back, who needs them, and what is earned on each. */
export function BuybackWholesaler({ deals, onAsk, onDelivered, onPharmacy, onReset }: Props) {
  const tx = useTx()
  const [open, setOpen] = useState("paracetamol")
  const deal = deals.find((d) => d.id === open) ?? deals[0]
  const step = stepOf(deal)
  const sum = money(deal)
  const waits = waitingFor(deal)
  const done = deals.filter((d) => d.delivered)
  const earned = done.reduce((all, d) => all + money(d).earns, 0)
  const saved = done.reduce((all, d) => all + d.qty, 0)

  return (
    <CartPage
      title={tx("Racheter et revendre", "Buy back and resell")}
      titleId="buyback-title"
      sub={tx("Des boîtes qu'une pharmacie vend trop lentement, et qu'une autre vend vite.", "Boxes one pharmacy sells too slowly, and another sells fast.")}
      side={
        <section data-testid="buyback-deal" aria-live="polite" className="flex flex-col gap-5">
          <div>
            <h3 className="break-words text-[22px] font-semibold leading-tight tracking-tight">{deal.product}</h3>
            <p className="mt-2 text-[15px] leading-6">
              {tx(
                `${deal.qty} boîtes ne seront pas vendues avant la date chez ${deal.from}. ${deal.to} peut les vendre en ${deal.sellDays} jours environ.`,
                `${deal.qty} boxes will not sell before the date at ${deal.from}. ${deal.to} can sell them in about ${deal.sellDays} days.`
              )}
            </p>
          </div>
          <Facts
            rows={[
              { name: tx(`${deal.to} vous paie`, `${deal.to} pays you`), value: francs(sum.pay, tx) },
              { name: tx(`Vous payez ${deal.from}`, `You pay ${deal.from}`), value: francs(sum.get, tx) },
            ]}
          />
          <div className="flex items-end justify-between gap-3">
            <span className="text-[17px] leading-tight tracking-tight text-muted-foreground">{tx("Vous gagnez", "You earn")}</span>
            <span data-testid="buyback-earns" className={cn(BIG, "whitespace-nowrap text-[44px] leading-[0.9]")}>{francs(sum.earns, tx)}</span>
          </div>
          <p className="text-sm leading-5 text-muted-foreground">
            {tx(`Avec ${deal.qty} boîtes neuves, vous gagneriez ${francs(sum.newBoxes, tx)}. Transport non compté.`, `With ${deal.qty} new boxes you would earn ${francs(sum.newBoxes, tx)}. Transport not counted.`)}
          </p>

          {step === "found" && <button type="button" data-testid="buyback-ask" onClick={() => onAsk(deal.id)} className={cn(ACTION, BLACK)}>{tx("Demander aux deux pharmacies", "Ask both pharmacies")}</button>}
          {step === "asked" && (
            <>
              <p data-testid="buyback-waits" className="text-[15px] font-semibold">{waits === "from" ? tx(`${deal.from} n'a pas encore répondu.`, `${deal.from} has not answered yet.`) : tx(`${deal.from} a dit oui. ${deal.to} n'a pas encore répondu.`, `${deal.from} said yes. ${deal.to} has not answered yet.`)}</p>
              <button type="button" data-testid="buyback-see" onClick={onPharmacy} className={cn(ACTION, LIME)}>{tx("Voir ce que la pharmacie reçoit", "See what the pharmacy gets")}</button>
            </>
          )}
          {step === "ready" && (
            <>
              <p className="text-[15px] font-semibold">{tx("Les deux ont dit oui. Contrôlez chaque boîte avant de la revendre.", "Both said yes. Check every box before you sell it again.")}</p>
              <button type="button" data-testid="buyback-delivered" onClick={() => onDelivered(deal.id)} className={cn(ACTION, BLACK)}>{tx("Boîtes livrées", "Boxes delivered")}</button>
            </>
          )}
          {step === "refused" && <p className="text-[15px] font-semibold">{tx("Une pharmacie a dit non. Rien ne bouge.", "One pharmacy said no. Nothing moves.")}</p>}
          {step === "delivered" && <p className="text-[15px] font-semibold">{tx(`Livré chez ${deal.to}.`, `Delivered to ${deal.to}.`)}</p>}
          <p className="text-sm leading-5 text-muted-foreground">{tx("Rien ne bouge sans deux oui, et seulement si la loi du pays permet de revendre une boîte reprise.", "Nothing moves without two yeses, and only if the country's law allows a returned box to be sold again.")}</p>
        </section>
      }
    >
      <ul className="@container border-t border-border">
        {deals.map((d) => {
          const now = stepOf(d)
          return (
            <li key={d.id} className="border-b border-border">
              <button type="button" data-testid="buyback-row" aria-pressed={d.id === deal.id} onClick={() => setOpen(d.id)} className={cn(`grid w-full grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-x-4 px-2 py-3.5 text-left hover:bg-muted ${RING}`, d.id === deal.id && "bg-muted")}>
                <span className="h-[4.5rem] w-[4.5rem]"><OrderPack name={d.product} /></span>
                <span className="flex min-w-0 flex-col items-start gap-1.5">
                  <strong className="max-w-full break-words text-[17px] font-medium leading-tight tracking-tight">{d.product}</strong>
                  <span className="text-sm">{tx(`De ${d.from} à ${d.to}`, `${d.from} to ${d.to}`)}</span>
                  <span className="text-sm text-muted-foreground">{tx(`${d.qty} boîtes, encore ${d.months} mois`, `${d.qty} boxes, ${d.months} months left`)}</span>
                  {now !== "found" && <Tag tone={now === "refused" ? "red" : now === "asked" ? "black" : "lime"} data-testid="buyback-step">{word(now, tx)}</Tag>}
                </span>
                <span className="flex flex-col items-end gap-1">
                  <span className="text-sm text-muted-foreground">{tx("Vous gagnez", "You earn")}</span>
                  <span className="whitespace-nowrap text-[22px] font-semibold leading-none tracking-tight">{francs(money(d).earns, tx)}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p data-testid="buyback-sum" role="status" className="text-[15px] font-semibold">{done.length > 0 && tx(`${saved} boîtes sauvées, ${francs(earned, tx)} gagnés.`, `${saved} boxes saved, ${francs(earned, tx)} earned.`)}</p>
        {deals.some((d) => d.asked) && <button type="button" data-testid="buyback-reset" onClick={onReset} className={cn(CHIP, "px-4")}>{tx("Recommencer l'exemple", "Start the example again")}</button>}
      </div>
    </CartPage>
  )
}
