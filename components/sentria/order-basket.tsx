"use client"

import { useEffect, useState } from "react"

import { ArrowUpRight } from "@/lib/icons"
import { useTx } from "@/lib/i18n"
import { basketCsv, basketText, boxes, type Basket } from "@/lib/order-check"
import type { Place } from "@/lib/order-sources"
import { readWholesalers, siteName, type Wholesaler } from "@/lib/wholesalers"

const RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--ink)]"
const PILL = `inline-flex min-h-11 max-w-full items-center justify-center gap-1.5 rounded-full border border-white/40 px-4 text-[15px] font-semibold hover:bg-white/10 disabled:opacity-50 ${RING}`

/** The whole order in one place: take the list with you, open the wholesaler's site, then say it is ordered. SentrIA sends
 *  nothing and does not know what a wholesaler has. With `place` it is the order for that wholesaler only. */
export function OrderBasket({ place, basket, busy, onOrdered, onAddSite }: { place?: Place; basket: Basket; busy: boolean; onOrdered?: () => void; onAddSite: () => void }) {
  const tx = useTx()
  const [sites, setSites] = useState<Wholesaler[] | null>(null)
  const [note, setNote] = useState<{ basket: Basket; text: string } | null>(null)
  useEffect(() => setSites(readWholesalers("pharmacie").filter((w) => w.site)), [])
  // Once the order changes, what was copied is no longer the list on screen: the note goes.
  const said = note?.basket === basket ? note.text : ""
  const setSaid = (text: string) => setNote({ basket, text })

  const shown = place ? (place.site ? [{ id: place.key, name: place.name, site: place.site }] : []) : sites
  const total = basket.reduce((sum, item) => sum + item.qty, 0)
  const none = basket.length === 0

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(basketText(basket))
      setSaid(tx("Liste copiée. Collez-la où vous commandez.", "List copied. Paste it where you order."))
    } catch {
      setSaid(tx("La copie n'a pas marché. Téléchargez la liste.", "The copy did not work. Download the list."))
    }
  }
  const download = () => {
    const url = URL.createObjectURL(new Blob([basketCsv(basket, tx)], { type: "text/csv;charset=utf-8" }))
    const link = document.createElement("a")
    link.href = url
    link.download = `${tx("commande", "order")}-${new Date().toLocaleDateString("sv-SE")}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div data-testid="order-basket" className="squircle rounded-[28px] bg-[var(--ink)] p-5 text-white sm:p-6">
      <h3 className="text-[15px] font-semibold text-white/70">{place ? tx(`Votre commande chez ${place.name}`, `Your order from ${place.name}`) : tx("Votre commande", "Your order")}</h3>
      <p className="mt-1 font-heading text-[32px] font-semibold leading-tight text-brand">{boxes(total, tx)}</p>
      <p className="text-[15px]">{tx(`${basket.length} produit${basket.length > 1 ? "s" : ""}`, `${basket.length} medicine${basket.length === 1 ? "" : "s"}`)}</p>

      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" data-testid="order-copy" disabled={none} onClick={() => void copy()} className={`min-h-12 flex-1 whitespace-nowrap rounded-full bg-brand px-5 text-[15px] font-bold text-brand-foreground hover:opacity-90 disabled:opacity-50 ${RING}`}>
          {tx("Copier la liste", "Copy the list")}
        </button>
        <button type="button" data-testid="order-download" disabled={none} onClick={download} className={`${PILL} min-h-12`}>{tx("Télécharger", "Download")}</button>
      </div>
      <p role="status" className="mt-2 text-sm text-white/80 empty:hidden">{said}</p>

      {shown !== null && (
        <div data-testid="order-sites" className="mt-5 border-t border-white/20 pt-4">
          {shown.length === 0 ? (
            <button type="button" onClick={onAddSite} className={`min-h-11 text-left text-sm font-semibold underline underline-offset-4 ${RING}`}>{tx("Ajouter le site de votre grossiste", "Add your wholesaler's website")}</button>
          ) : (
            <>
              <p className="text-sm text-white/70">{tx("Ouvrir le site du grossiste", "Open the wholesaler's site")}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {shown.map((w) => (
                  <a key={w.id} href={w.site ?? undefined} target="_blank" rel="noopener noreferrer" data-testid="order-site" className={PILL}>
                    <span className="truncate">{w.name || siteName(w.site ?? "")}</span>
                    <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {onOrdered && (
        <div className="mt-5 border-t border-white/20 pt-4">
          <p className="text-sm text-white/70">{place ? tx(`Commande envoyée à ${place.name} ? Dites-le à SentrIA.`, `Order sent to ${place.name}? Tell SentrIA.`) : tx("Commande envoyée ? Dites-le à SentrIA.", "Order sent? Tell SentrIA.")}</p>
          <button type="button" data-testid="order-done" disabled={busy || none} onClick={onOrdered} className={`mt-2 min-h-12 w-full rounded-full bg-white px-5 text-[15px] font-bold text-[var(--ink)] hover:bg-white/90 disabled:opacity-50 ${RING}`}>
            {tx("C'est commandé", "I ordered it")}
          </button>
        </div>
      )}
    </div>
  )
}
