"use client"

import { useEffect, useMemo, useState } from "react"

import { useTx } from "@/lib/i18n"
import { type Basket, boxes, dayName, moveLine, type markOrdered, type OrderLine, type OrderReady } from "@/lib/order-check"
import { type Fact, learn, type Place, placeKey, places, type saveFacts, whereToOrder } from "@/lib/order-sources"
import { cn } from "@/lib/utils"
import { readWholesalers } from "@/lib/wholesalers"
import { OrderBasket } from "./order-basket"
import { NOWHERE, PlaceLine, PlaceSteps } from "./order-places"
import { Cells, GRID, OrderRow, RING } from "./order-row"

const PILL = "justify-self-end whitespace-nowrap rounded-full px-3.5 py-1.5 text-[15px] font-bold tabular-nums"

function Head() {
  const tx = useTx()
  return (
    <div aria-hidden="true" className={cn(GRID, "hidden border-b-2 border-brand pb-2.5 pl-12 pr-3 text-sm text-muted-foreground md:grid md:grid-cols-[minmax(0,1fr)_2.75rem_7.75rem_6.5rem_4rem]")}>
      <span>{tx("Produit", "Medicine")}</span>
      <span>{tx("Reste", "Left")}</span>
      <span>{tx("Se vend", "Sells")}</span>
      <span>{tx("Tient encore", "Will last")}</span>
      <span className="text-center">{tx("Boîtes", "Boxes")}</span>
    </div>
  )
}

type Props = {
  check: OrderReady
  onChange: (next: OrderReady) => void
  onAddSite: () => void
  mark: typeof markOrdered
  note: typeof saveFacts
  /** The wholesalers of an example. Absent: the pharmacy's own. */
  madeUp?: Place[]
}

/** What to order. With two wholesalers or more it goes one wholesaler at a time: what one does not have moves to the next,
 *  and what was ordered there once is sent there at once the next time (F-SOURCE). */
export function OrderReadyList({ check, onChange, onAddSite, mark, note, madeUp }: Props) {
  const tx = useTx()
  // The list of wholesalers is in the browser: read after the first render.
  const [mine, setMine] = useState<Place[]>([])
  useEffect(() => setMine(places(readWholesalers("pharmacie"))), [])
  const [asked, setAsked] = useState<string | null>(null)
  const [moved, setMoved] = useState<{ facts: Fact[]; before: OrderReady["order"][number]; text: string } | null>(null)
  const [out, setOut] = useState<string[]>([])
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(false)
  const all = madeUp ?? mine
  const choosing = Boolean(check.can_source) && all.length > 1
  const whereIs = (line: OrderLine) => whereToOrder(line.sources, all)
  const stepOf = (line: OrderLine) => whereIs(line).at?.key ?? NOWHERE
  const count = (key: string) => check.order.filter((l) => stepOf(l) === key).length
  // The step that was picked, while it has something left; else the first wholesaler that has.
  const step = asked && count(asked) > 0 ? asked : ([...all.map((p) => p.key), NOWHERE].find((key) => count(key) > 0) ?? NOWHERE)
  const place = choosing ? all.find((p) => p.key === step) : undefined
  const lines = choosing ? check.order.filter((l) => stepOf(l) === step) : check.order
  const basket = useMemo(
    () => lines.filter((l) => !out.includes(l.product)).map((l) => ({ product: l.product, qty: Number(typed[l.product] ?? l.order) })).filter((l) => l.qty > 0),
    // `lines` is new on each render: what it is made of is listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [check.order, mine, step, choosing, out, typed]
  )

  const put = (line: OrderReady["order"][number]) => onChange({ ...check, order: check.order.map((l) => (l.product === line.product ? line : l)) })
  /** Tell the API where a product is not (or forget it), then move it. */
  const tell = async (line: OrderReady["order"][number], facts: Fact[]) => {
    setBusy(true)
    setProblem(false)
    const saved = await note(facts)
    setBusy(false)
    if (!saved) {
      setProblem(true)
      return null
    }
    const today = new Date().toLocaleDateString("sv-SE")
    const next = { ...line, sources: facts.reduce((s, f) => learn(s, placeKey(f.wholesaler), f.has, today), line.sources ?? []) }
    put(next)
    return next
  }
  const missing = async (line: OrderReady["order"][number], at: Place) => {
    setAsked(step)
    const next = await tell(line, [{ product: line.product, wholesaler: at.name, has: false }])
    if (!next) return
    const to = whereIs(next).at
    const had = line.sources?.find((s) => s.wholesaler === at.key)?.has ?? null
    setMoved({
      before: line,
      facts: [{ product: line.product, wholesaler: at.name, has: had }],
      text: to ? tx(`${line.product} : à commander chez ${to.name}.`, `${line.product}: order it from ${to.name}.`) : tx(`${line.product} : aucun de vos grossistes ne l'avait.`, `${line.product}: none of your wholesalers had it.`),
    })
  }
  const again = (line: OrderReady["order"][number]) => {
    setMoved(null)
    void tell(line, whereIs(line).notAt.map((p) => ({ product: line.product, wholesaler: p.name, has: null })))
  }
  const undo = async () => {
    if (!moved) return
    setBusy(true)
    const saved = await note(moved.facts)
    setBusy(false)
    setProblem(!saved)
    if (!saved) return
    put(moved.before)
    setMoved(null)
  }

  const save = async (items: Basket) => {
    setBusy(true)
    setProblem(false)
    setMoved(null)
    const from = items.some((i) => i.qty > 0) ? place : undefined
    const saved = await mark(items, from?.name)
    setBusy(false)
    if (!saved) return setProblem(true)
    const every = [...check.order, ...check.on_way]
    onChange(
      saved.reduce((now, one) => {
        const line = every.find((l) => l.product === one.product)
        if (!line) return now
        const known = line.sources?.some((s) => s.has && s.wholesaler === from?.key)
        // Ordered: it is found there. Taken back: what that order taught goes, as on the server.
        const sources = one.ordered > 0 ? (from && !known ? learn(line.sources, from.key, true, one.ordered_on) : line.sources) : line.sources?.filter((s) => !(s.has && s.on === one.ordered_on))
        return moveLine(now, { ...line, sources }, one.ordered > 0 ? one : null)
      }, check)
    )
  }
  const more = check.enough_count - check.enough.length

  return (
    <div className="grid gap-x-6 gap-y-8 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0">
        {problem && <p role="alert" className="mb-4 rounded-2xl bg-[var(--tag-critical-bg)] px-4 py-3 text-sm font-medium text-[var(--tag-critical-fg)]">{tx("Ce n'est pas enregistré. Réessayez.", "This is not saved. Try again.")}</p>}

        {check.order.length === 0 ? (
          <p data-testid="order-none" className="rounded-3xl bg-muted px-5 py-6 text-[15px]">
            {tx("Rien à commander aujourd'hui, parmi les produits que SentrIA connaît.", "Nothing to order today, among the products SentrIA knows.")}
          </p>
        ) : (
          <>
            {choosing && <PlaceSteps all={all} count={count} step={step} onStep={(key) => { setAsked(key); setMoved(null) }} />}
            {moved && (
              <p role="status" data-testid="order-moved" className="mb-4 rounded-2xl bg-muted px-4 py-2 text-[15px]">
                {moved.text}{" "}
                <button type="button" disabled={busy} onClick={() => void undo()} className={`min-h-11 rounded-full px-2 font-bold underline underline-offset-4 disabled:opacity-50 ${RING}`}>{tx("Annuler", "Undo")}</button>
              </p>
            )}
            {choosing && step === NOWHERE && (
              <p className="mb-4 max-w-[62ch] text-[15px] leading-6">{tx("Aucun de vos grossistes n'avait ces produits. SentrIA les propose à nouveau après 30 jours.", "None of your wholesalers had these. SentrIA suggests them again after 30 days.")}</p>
            )}
            <Head />
            <ul data-testid="order-list">
              {lines.map((line) => (
                <OrderRow
                  key={line.product}
                  line={line}
                  cover={check.cover_days}
                  on={!out.includes(line.product)}
                  qty={typed[line.product] ?? String(line.order)}
                  onToggle={() => setOut((now) => (now.includes(line.product) ? now.filter((p) => p !== line.product) : [...now, line.product]))}
                  onQty={(qty) => setTyped((now) => ({ ...now, [line.product]: qty }))}
                >
                  {choosing && <PlaceLine product={line.product} where={whereIs(line)} busy={busy} onMissing={() => place && void missing(line, place)} onAgain={() => again(line)} />}
                </OrderRow>
              ))}
            </ul>
            {check.order_count > check.order.length && (
              <p className="px-3 pt-3 text-sm text-muted-foreground">{tx(`Les ${check.order.length} plus urgents sur ${check.order_count}.`, `The ${check.order.length} most urgent of ${check.order_count}.`)}</p>
            )}
          </>
        )}
      </div>

      {check.order.length > 0 && !(choosing && step === NOWHERE) && (
        <aside className="xl:row-span-2">
          <div className="sticky top-0"><OrderBasket place={place} basket={basket} busy={busy} onAddSite={onAddSite} onOrdered={check.can_mark ? () => void save(basket) : undefined} /></div>
        </aside>
      )}

      <div className="min-w-0 space-y-8 empty:hidden">
        {check.on_way.length > 0 && (
          <section data-testid="order-onway">
            <h3 className="font-heading text-xl font-semibold">{tx("Déjà commandés", "Already ordered")}</h3>
            <ul className="mt-2">
              {check.on_way.map((line) => (
                <li key={line.product} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border px-3 py-2.5">
                  <span className="min-w-0 break-words text-[15px] font-semibold">{line.product}</span>
                  <span className="flex items-center gap-3 text-[15px] tabular-nums">
                    {tx(`${boxes(line.ordered, tx)}, le ${dayName(line.ordered_on, tx)}`, `${boxes(line.ordered, tx)}, ${dayName(line.ordered_on, tx)}`)}
                    <button type="button" disabled={busy} onClick={() => void save([{ product: line.product, qty: 0 }])} aria-label={tx(`Annuler ${line.product}`, `Undo ${line.product}`)} className={`min-h-11 rounded-full px-3 text-sm font-bold underline underline-offset-4 hover:bg-muted disabled:opacity-50 ${RING}`}>
                      {tx("Annuler", "Undo")}
                    </button>
                  </span>
                </li>
              ))}
            </ul>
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
      </div>
    </div>
  )
}
