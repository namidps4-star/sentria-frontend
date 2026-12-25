"use client"

import { useState } from "react"

import { francs, money, waitingFor, type Answer, type Deal } from "@/lib/buyback-example"
import { useTx } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { ACTION, BIG, BLACK, LIME, Tick } from "./cart-parts"
import { OrderPack } from "./order-pack"

type Side = "from" | "to"
type Props = { deals: Deal[]; onAnswer: (id: string, side: Side, says: Answer) => void; onWholesaler: () => void }

/** What a pharmacy would get: one question at a time, with the money and a yes or a no. */
export function BuybackPharmacy({ deals, onAnswer, onWholesaler }: Props) {
  const tx = useTx()
  const deal = deals.find((d) => waitingFor(d))
  const side = deal && waitingFor(deal)

  if (!deal || !side) {
    return (
      <section data-testid="buyback-none" className="max-w-[62ch]">
        <h2 className={cn(BIG, "-ml-0.5 text-[52px] leading-none sm:text-[64px]")}>{tx("Aucune demande", "No question")}</h2>
        <p className="mt-4 text-[15px] leading-6">{tx("Le grossiste n'attend pas de réponse. Sur son écran, choisissez un produit et demandez aux deux pharmacies.", "The wholesaler is not waiting for an answer. On its screen, pick a medicine and ask both pharmacies.")}</p>
        <button type="button" data-testid="buyback-back" onClick={onWholesaler} className={cn(ACTION, BLACK, "mt-6 flex-none px-6")}>{tx("Voir l'écran du grossiste", "See the wholesaler's screen")}</button>
      </section>
    )
  }
  return <Question key={`${deal.id}-${side}`} deal={deal} side={side} onAnswer={(says) => onAnswer(deal.id, side, says)} />
}

function Question({ deal, side, onAnswer }: { deal: Deal; side: Side; onAnswer: (says: Answer) => void }) {
  const tx = useTx()
  const [seen, setSeen] = useState<number[]>([])
  const sum = money(deal)
  const sells = side === "from"
  const checks = [
    tx(`Les ${deal.qty} boîtes ont encore ${deal.months} mois`, `All ${deal.qty} boxes have ${deal.months} months left`),
    tx("Fermées et propres", "Closed and clean"),
    tx("Gardées à la bonne température", "Kept at the right temperature"),
  ]
  const ready = !sells || seen.length === checks.length
  const figures = sells
    ? [{ name: tx("Vous recevez", "You get"), value: francs(sum.get, tx) }, { name: tx("Si vous les gardez", "If you keep them"), value: francs(0, tx) }]
    : [{ name: tx("Vous payez", "You pay"), value: francs(sum.pay, tx) }, { name: tx("Vous économisez", "You save"), value: francs(sum.saves, tx) }]

  return (
    <section data-testid="buyback-question" className="max-w-[34rem]">
      <p data-testid="buyback-who" className="text-lg tracking-tight text-muted-foreground">{sells ? deal.from : deal.to}</p>
      <h2 className={cn(BIG, "-ml-0.5 mt-1 text-balance text-[40px] leading-[1.02] sm:text-[52px]")}>
        {sells
          ? tx(`Votre grossiste peut racheter ${deal.qty} boîtes`, `Your wholesaler can buy back ${deal.qty} boxes`)
          : tx(`Votre grossiste a ${deal.qty} boîtes moins chères`, `Your wholesaler has ${deal.qty} cheaper boxes`)}
      </h2>
      <div className="mt-6 grid grid-cols-[5.25rem_minmax(0,1fr)] items-center gap-4">
        <span className="h-[5.25rem] w-[5.25rem]"><OrderPack name={deal.product} /></span>
        <p className="text-[15px] leading-6">
          <strong className="block text-[17px] font-medium tracking-tight">{deal.product}</strong>
          {sells
            ? tx(`Vous en vendez ${deal.slow} par mois. Ces ${deal.qty} boîtes seront encore là à la date, dans ${deal.months} mois.`, `You sell ${deal.slow} a month. These ${deal.qty} boxes will still be here on the date, in ${deal.months} months.`)
            : tx(`Elles viennent d'une autre pharmacie. Encore ${deal.months} mois. Au rythme de vos ventes, tout est vendu en ${deal.sellDays} jours environ.`, `They come from another pharmacy. ${deal.months} months left. At the speed you sell, all are sold in about ${deal.sellDays} days.`)}
        </p>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-1.5">
        {figures.map((f, i) => (
          <div key={f.name} className={cn("min-w-0 p-4", i === 0 ? LIME : "bg-muted")}>
            <dt className="text-sm">{f.name}</dt>
            <dd className={cn(BIG, "mt-2 whitespace-nowrap text-[30px] leading-none sm:text-[38px]")}>{f.value}</dd>
          </div>
        ))}
      </dl>

      {sells && (
        <fieldset className="mt-7">
          <legend className="text-[17px] font-semibold tracking-tight">{tx("Regardez d'abord les boîtes", "Look at the boxes first")}</legend>
          {checks.map((words, i) => (
            <label key={words} className="mt-2 flex cursor-pointer items-center gap-3 text-[15px]">
              <Tick checked={seen.includes(i)} onChange={() => setSeen((now) => (now.includes(i) ? now.filter((x) => x !== i) : [...now, i]))} />
              {words}
            </label>
          ))}
        </fieldset>
      )}

      <div className="mt-7 flex gap-1.5">
        <button type="button" data-testid="buyback-no" onClick={() => onAnswer("no")} className={cn(ACTION, "bg-muted")}>{sells ? tx("Non, je les garde", "No, keep them") : tx("Non merci", "No thanks")}</button>
        <button type="button" data-testid="buyback-yes" disabled={!ready} aria-describedby={ready ? undefined : "buyback-first"} onClick={() => onAnswer("yes")} className={cn(ACTION, BLACK)}>{sells ? tx("Oui, je les revends", "Yes, sell them back") : tx("Oui, je les prends", "Yes, I take them")}</button>
      </div>
      {!ready && <p id="buyback-first" className="mt-2 text-sm">{tx("Cochez les trois lignes pour dire oui.", "Tick the three lines to say yes.")}</p>}
      <p className="mt-5 text-sm leading-5 text-muted-foreground">
        {sells
          ? tx("Le grossiste ne voit que les boîtes que vous partagez, jamais le reste de votre stock.", "The wholesaler sees only the boxes you share, never the rest of your stock.")
          : tx("Le grossiste contrôle chaque boîte avant de la revendre.", "The wholesaler checks every box before selling it again.")}
      </p>
    </section>
  )
}
