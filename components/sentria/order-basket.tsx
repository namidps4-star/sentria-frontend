"use client"

import { useEffect, useState } from "react"

import { ArrowUpRight } from "@/lib/icons"
import { useTx } from "@/lib/i18n"
import { basketCsv, basketText, boxes, type Basket } from "@/lib/order-check"
import type { Codes } from "@/lib/order-file"
import { readWholesalers, siteName, type Wholesaler } from "@/lib/wholesalers"
import { AddonOffer } from "./addon-offer"
import { SiteFileSteps, useSiteFile } from "./order-site-file"

const RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--ink)]"
const PILL = `inline-flex min-h-11 max-w-full items-center justify-center gap-1.5 rounded-full border border-white/40 px-4 text-[15px] font-semibold hover:bg-white/10 disabled:opacity-50 ${RING}`

/** One wholesaler's site. One that takes an order file gets the order with the same tap. */
function SiteLink({ w, basket, codes }: { w: Wholesaler; basket: Basket; codes: Codes }) {
  const made = useSiteFile(w, basket, codes)
  const tx = useTx()
  const [opened, setOpened] = useState(false)
  return (
    <>
      {!w.site && made && <button type="button" data-testid="order-site" disabled={basket.length === 0} onClick={() => { made.send(); setOpened(true) }} className={PILL}><span className="truncate">{w.name || tx("Votre grossiste", "Your wholesaler")}</span></button>}
      {w.site && <a href={made?.file.page ?? w.site ?? undefined} target="_blank" rel="noopener noreferrer" data-testid="order-site" onClick={() => { made?.send(); setOpened(true) }} className={PILL}>
        <span className="truncate">{w.name || siteName(w.site ?? "")}</span>
        <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
      </a>}
      {made && opened && basket.length > 0 && <div className="basis-full py-2"><SiteFileSteps made={made} /></div>}
    </>
  )
}

/** Take a list away: on the clipboard or as a file. `said` is what the copy did, until the order changes. */
export function useTake(basket: Basket, name?: string) {
  const tx = useTx()
  const [note, setNote] = useState<{ basket: Basket; text: string } | null>(null)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(basketText(basket))
      setNote({ basket, text: tx("Liste copiée. Collez-la où vous commandez.", "List copied. Paste it where you order.") })
    } catch {
      setNote({ basket, text: tx("La copie n'a pas marché. Téléchargez la liste.", "The copy did not work. Download the list.") })
    }
  }
  const download = () => {
    const url = URL.createObjectURL(new Blob([basketCsv(basket, tx)], { type: "text/csv;charset=utf-8" }))
    const link = document.createElement("a")
    const from = name ? `-${name.replace(/[^\p{L}\p{N}]+/gu, "-")}` : ""
    link.href = url
    link.download = `${tx("commande", "order")}${from}-${new Date().toLocaleDateString("sv-SE")}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }
  return { said: note && basketText(note.basket) === basketText(basket) ? note.text : "", copy, download }
}

/** The whole order in one place: take the list with you, open the wholesaler's site, then say it is ordered. SentrIA sends
 *  nothing and does not know what a wholesaler has. With several wholesalers (`split`) it only counts, and "Order" opens one cart for each (order-cart.tsx). */
export function OrderBasket({ basket, busy, onOrdered, onAddSite, split, codes }: { codes: Codes; split?: { places: number; onOrder: () => void }; basket: Basket; busy: boolean; onOrdered?: () => void; onAddSite: () => void }) {
  const tx = useTx()
  const [sites, setSites] = useState<Wholesaler[] | null>(null)
  const { said, copy, download } = useTake(basket)
  useEffect(() => setSites(readWholesalers("pharmacie").filter((w) => w.site || w.file)), [])

  const total = basket.reduce((sum, item) => sum + item.qty, 0)
  const none = basket.length === 0

  if (split)
    return (
      <div data-testid="order-basket" className="squircle rounded-[28px] bg-[var(--ink)] p-5 text-white sm:p-6">
        <h3 className="text-[15px] font-semibold text-white/70">{tx("Toute votre commande", "Your whole order")}</h3>
        <p className="mt-1 font-heading text-[32px] font-semibold leading-tight text-brand">{boxes(total, tx)}</p>
        <p className="text-[15px]">
          {tx(
            `${basket.length} produit${basket.length > 1 ? "s" : ""}, ${split.places} grossiste${split.places > 1 ? "s" : ""}`,
            `${basket.length} medicine${basket.length === 1 ? "" : "s"}, ${split.places} wholesaler${split.places === 1 ? "" : "s"}`
          )}
        </p>
        <button type="button" data-testid="order-split" disabled={none} onClick={split.onOrder} className={`mt-5 min-h-12 w-full rounded-full bg-brand px-5 text-[15px] font-bold text-brand-foreground hover:opacity-90 disabled:opacity-50 ${RING}`}>
          {tx("Commander", "Order")}
        </button>
      </div>
    )

  return (
    <div data-testid="order-basket" className="squircle rounded-[28px] bg-[var(--ink)] p-5 text-white sm:p-6">
      <h3 className="text-[15px] font-semibold text-white/70">{tx("Votre commande", "Your order")}</h3>
      <p className="mt-1 font-heading text-[32px] font-semibold leading-tight text-brand">{boxes(total, tx)}</p>
      <p className="text-[15px]">{tx(`${basket.length} produit${basket.length > 1 ? "s" : ""}`, `${basket.length} medicine${basket.length === 1 ? "" : "s"}`)}</p>

      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" data-testid="order-copy" disabled={none} onClick={() => void copy()} className={`min-h-12 flex-1 whitespace-nowrap rounded-full bg-brand px-5 text-[15px] font-bold text-brand-foreground hover:opacity-90 disabled:opacity-50 ${RING}`}>
          {tx("Copier la liste", "Copy the list")}
        </button>
        <button type="button" data-testid="order-download" disabled={none} onClick={download} className={`${PILL} min-h-12`}>{tx("Télécharger", "Download")}</button>
      </div>
      <p role="status" className="mt-2 text-sm text-white/80 empty:hidden">{said}</p>

      {sites !== null && (
        <div data-testid="order-sites" className="mt-5 border-t border-white/20 pt-4">
          {sites.length === 0 ? (
            <button type="button" onClick={onAddSite} className={`min-h-11 text-left text-sm font-semibold underline underline-offset-4 ${RING}`}>{tx("Ajouter le site de votre grossiste", "Add your wholesaler's website")}</button>
          ) : (
            <>
              <p className="text-sm text-white/70">{tx("Ouvrir le site du grossiste", "Open the wholesaler's site")}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {sites.map((w) => (
                  <SiteLink key={w.id} w={w} basket={basket} codes={codes} />
                ))}
              </div>
              <AddonOffer box places={sites} />
            </>
          )}
        </div>
      )}

      {onOrdered && (
        <div className="mt-5 border-t border-white/20 pt-4">
          <p className="text-sm text-white/70">{tx("Commande envoyée ? Dites-le à SentrIA.", "Order sent? Tell SentrIA.")}</p>
          <button type="button" data-testid="order-done" disabled={busy || none} onClick={onOrdered} className={`mt-2 min-h-12 w-full rounded-full bg-white px-5 text-[15px] font-bold text-[var(--ink)] hover:bg-white/90 disabled:opacity-50 ${RING}`}>
            {tx("C'est commandé", "I ordered it")}
          </button>
        </div>
      )}
    </div>
  )
}
