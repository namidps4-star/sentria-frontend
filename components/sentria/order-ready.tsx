"use client"

import { useEffect, useMemo, useState } from "react"

import { useTx } from "@/lib/i18n"
import { type Basket, moveLine, type markOrdered, type OrderLine, type OrderReady } from "@/lib/order-check"
import { type Fact, learn, type Place, placeKey, places, type saveFacts, whereToOrder } from "@/lib/order-sources"
import { cn } from "@/lib/utils"
import { readWholesalers } from "@/lib/wholesalers"
import { OrderBasket } from "./order-basket"
import { OrderCarts } from "./order-carts"
import { NOWHERE, PlaceLine, PlaceSteps } from "./order-places"
import { OrderRest } from "./order-rest"
import { GRID, OrderRow, RING } from "./order-row"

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
  /** What stands above the list. */
  intro: React.ReactNode
  check: OrderReady
  onChange: (next: OrderReady) => void
  onAddSite: () => void
  mark: typeof markOrdered
  note: typeof saveFacts
  /** The wholesalers of an example. Absent: the pharmacy's own. */
  madeUp?: Place[]
}

/** What to order, and why. With two wholesalers or more the list is cut by wholesaler: what one does not have moves to the
 *  next, and what was ordered there once goes there at once the next time (F-SOURCE). "Order" then shows one cart each. */
export function OrderReadyList({ intro, check, onChange, onAddSite, mark, note, madeUp }: Props) {
  const tx = useTx()
  // The list of wholesalers is in the browser: read after the first render.
  const [mine, setMine] = useState<Place[]>([])
  useEffect(() => setMine(places(readWholesalers("pharmacie"))), [])
  const [carts, setCarts] = useState(false)
  const [opened, setOpened] = useState<string[]>([])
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
  const qtyOf = (l: OrderReady["order"][number]) => Number(typed[l.product] ?? l.order)
  const basket = useMemo(
    () =>
      check.order
        .filter((l) => !out.includes(l.product) && !(choosing && !whereToOrder(l.sources, all).at))
        .map((l) => ({ product: l.product, qty: Number(typed[l.product] ?? l.order) }))
        .filter((l) => l.qty > 0),
    [check.order, all, choosing, out, typed]
  )
  const toPlaces = new Set(check.order.filter((l) => basket.some((b) => b.product === l.product)).map(stepOf)).size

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

  const save = async (items: Basket, to?: Place) => {
    setBusy(true)
    setProblem(false)
    setMoved(null)
    const saved = await mark(items, to?.name)
    setBusy(false)
    if (!saved) {
      setProblem(true)
      return false
    }
    const every = [...check.order, ...check.on_way]
    onChange(
      saved.reduce((now, one) => {
        const line = every.find((l) => l.product === one.product)
        if (!line) return now
        const known = line.sources?.some((s) => s.has && s.wholesaler === to?.key)
        // Ordered: it is found there. Taken back: what that order taught goes, as on the server.
        const sources = one.ordered > 0 ? (to && !known ? learn(line.sources, to.key, true, one.ordered_on) : line.sources) : line.sources?.filter((s) => !(s.has && s.on === one.ordered_on))
        return moveLine(now, { ...line, sources }, one.ordered > 0 ? { ...one, wholesaler: to?.key ?? null } : null)
      }, check)
    )
    return true
  }
  const toggle = (product: string) => setOut((now) => (now.includes(product) ? now.filter((p) => p !== product) : [...now, product]))

  const alarm = problem && <p role="alert" className="mb-4 rounded-2xl bg-[var(--tag-critical-bg)] px-4 py-3 text-sm font-medium text-[var(--tag-critical-fg)]">{tx("Ce n'est pas enregistré. Réessayez.", "This is not saved. Try again.")}</p>
  const news = moved && (
    <p role="status" data-testid="order-moved" className="sticky top-0 z-10 mb-4 rounded-2xl bg-muted px-4 py-2 text-[15px]">
      {moved.text}{" "}
      <button type="button" disabled={busy} onClick={() => void undo()} className={`min-h-11 rounded-full px-2 font-bold underline underline-offset-4 disabled:opacity-50 ${RING}`}>{tx("Annuler", "Undo")}</button>
    </p>
  )

  if (carts && choosing)
    return (
      <OrderCarts
        all={all}
        check={check}
        basket={basket}
        whereIs={whereIs}
        qtyOf={qtyOf}
        busy={busy}
        opened={opened}
        onOpened={setOpened}
        onClose={() => setCarts(false)}
        onOrdered={save}
        onMissing={(line, at) => void missing(line, at)}
        onAgain={again}
        onAddSite={onAddSite}
        onToggle={(product) => {
          // A product with no boxes counts as out: ticked again, it takes the number SentrIA gave.
          const empty = typed[product] !== undefined && Number(typed[product]) === 0
          if (empty) setTyped((now) => Object.fromEntries(Object.entries(now).filter(([name]) => name !== product)))
          if (!empty || out.includes(product)) toggle(product)
        }}
      >
        {alarm}
        {news}
      </OrderCarts>
    )

  return (
    <section data-testid="orders" className="squircle rounded-[32px] border border-border bg-card p-5 text-card-foreground sm:p-7">
      {intro}
      <div className="grid gap-x-6 gap-y-8 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          {alarm}

          {check.order.length === 0 ? (
            <p data-testid="order-none" className="rounded-3xl bg-muted px-5 py-6 text-[15px]">
              {tx("Rien à commander aujourd'hui, parmi les produits que SentrIA connaît.", "Nothing to order today, among the products SentrIA knows.")}
            </p>
          ) : (
            <>
              {choosing && <PlaceSteps all={all} count={count} step={step} onStep={(key) => { setAsked(key); setMoved(null) }} />}
              {news}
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
                    onToggle={() => toggle(line.product)}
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

        {check.order.length > 0 && !(choosing && toPlaces === 0 && step === NOWHERE) && (
          <aside className="xl:row-span-2">
            <div className="sticky top-0"><OrderBasket codes={Object.fromEntries(check.order.map((l) => [l.product, l.cip]))} split={choosing ? { places: toPlaces, onOrder: () => { setMoved(null); setCarts(true) } } : undefined} basket={basket} busy={busy} onAddSite={onAddSite} onOrdered={check.can_mark ? () => void save(basket) : undefined} /></div>
          </aside>
        )}

        <div className="min-w-0 space-y-8 empty:hidden">
          <OrderRest check={check} busy={busy} onBack={(items) => void save(items)} />
        </div>
      </div>
    </section>
  )
}
