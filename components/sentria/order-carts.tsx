"use client"

import { useEffect, useRef } from "react"

import { useTx } from "@/lib/i18n"
import type { Basket, OrderLine, OrderReady, ToOrder } from "@/lib/order-check"
import type { Place, Where } from "@/lib/order-sources"
import { cn } from "@/lib/utils"
import { AddonOffer } from "./addon-offer"
import { CartLine, OrderCart } from "./order-cart"
import { RING } from "./order-row"

type Props = {
  all: Place[]
  check: OrderReady
  /** The ticked products of the whole order. */
  basket: Basket
  whereIs: (line: OrderLine) => Where
  qtyOf: (line: ToOrder) => number
  busy: boolean
  /** The wholesalers whose site was opened, or whose list was copied, and not ordered yet. */
  opened: string[]
  onOpened: (keys: string[]) => void
  onClose: () => void
  /** Saves "I ordered it", or its undo (zero boxes, no wholesaler). */
  onOrdered: (items: Basket, to?: Place) => Promise<boolean>
  onMissing: (line: ToOrder, at: Place) => void
  onAgain: (line: ToOrder) => void
  onToggle: (product: string) => void
  onAddSite: () => void
  /** What just happened: a failed save, a product that moved. */
  children?: React.ReactNode
}

/** After "Order": the same order, cut into one cart for each wholesaler that has something. */
export function OrderCarts({ all, check, basket, whereIs, qtyOf, busy, opened, onOpened, onClose, onOrdered, onMissing, onAgain, onToggle, onAddSite, children }: Props) {
  const tx = useTx()
  const title = useRef<HTMLHeadingElement>(null)
  // The button that was tapped is gone: a keyboard or a screen reader starts again from here.
  useEffect(() => title.current?.focus(), [])

  const carts = all
    .map((place) => {
      const lines = check.order.filter((l) => whereIs(l).at?.key === place.key)
      return { place, lines, sent: check.on_way.filter((l) => l.wholesaler === place.key), basket: basket.filter((b) => lines.some((l) => l.product === b.product)) }
    })
    .filter((c) => c.lines.length + c.sent.length > 0)
  const nowhere = check.order.filter((l) => !whereIs(l).at)
  const wide = ["", "max-w-[30rem]", "@2xl:grid-cols-2"][carts.length] ?? "@2xl:grid-cols-2 @5xl:grid-cols-3"

  return (
    <section data-testid="orders" className="@container">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2 ref={title} tabIndex={-1} className="max-w-[62ch] text-[15px] font-normal leading-6 outline-none">
          {tx("Un panier par grossiste. SentrIA ouvre le site, vous envoyez la commande.", "One cart for each wholesaler. SentrIA opens the site, you send the order.")}
        </h2>
        <button type="button" data-testid="carts-back" onClick={onClose} className={`min-h-11 bg-muted px-4 text-[15px] font-semibold hover:opacity-80 ${RING}`}>{tx("Retour à la liste", "Back to the list")}</button>
      </div>
      {children}
      <AddonOffer places={carts.filter((c) => c.lines.length > 0).map((c) => c.place)} />

      {/* Each cart draws the line on its left; the first of a row falls outside and is cut off. */}
      <div className="overflow-hidden">
        <div className={cn("-ml-[25px] grid gap-x-6 gap-y-14", wide)}>
          {carts.map(({ place, lines, sent, basket: mine }) => (
            <OrderCart
              key={place.key}
              place={place}
              lines={lines.map((line) => ({ line, qty: qtyOf(line), on: mine.some((b) => b.product === line.product), where: whereIs(line) }))}
              basket={mine}
              sent={sent}
              opened={opened.includes(place.key)}
              busy={busy}
              onOpen={() => onOpened([...opened, place.key])}
              onOrdered={() => void onOrdered(mine, place).then((saved) => saved && onOpened(opened.filter((k) => k !== place.key)))}
              onBack={(items) => void onOrdered(items)}
              onMissing={(line) => onMissing(line, place)}
              onToggle={onToggle}
              onAddSite={onAddSite}
            />
          ))}
        </div>
      </div>

      {nowhere.length > 0 && (
        <section data-testid="carts-nowhere" className="mt-14 max-w-[30rem]">
          <h3 className="font-heading text-[32px] font-normal leading-tight tracking-[-0.045em]">{tx("Introuvable", "Not found")}</h3>
          <p className="mt-2 text-[15px] leading-6">{tx("Aucun de vos grossistes n'avait ces produits. SentrIA les propose à nouveau après 30 jours.", "None of your wholesalers had these. SentrIA suggests them again after 30 days.")}</p>
          <ul className="mt-2">
            {nowhere.map((line) => (
              <CartLine key={line.product} product={line.product} qty={qtyOf(line)} where={whereIs(line)} chip={{ words: tx("Chercher à nouveau", "Look again"), onClick: () => onAgain(line), busy }} />
            ))}
          </ul>
        </section>
      )}
    </section>
  )
}
