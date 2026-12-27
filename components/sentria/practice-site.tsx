"use client"

import { useEffect, useState } from "react"

import { PRACTICE } from "@/lib/order-example"
import { type PracticeLine, type PracticePage, readPracticeFile } from "@/lib/practice"

/* A stand-in for a wholesaler's website (F-PRACTICE). It must not look like SentrIA, so it has its own colours, the same in
 * light and dark, and real page loads like most of those sites. The cart is in this tab only: nothing leaves the browser. */

const CART = "practice_cart"
const BUTTON = "inline-flex min-h-12 cursor-pointer items-center rounded bg-[#17324d] px-6 font-semibold text-white hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17324d] focus-visible:ring-offset-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#17324d] has-[:focus-visible]:ring-offset-2"

function readCart(): PracticeLine[] {
  try {
    return readPracticeFile(sessionStorage.getItem(CART) ?? "")
  } catch {
    return []
  }
}

export function PracticeSite({ page, lang }: { page: PracticePage; lang: "fr" | "en" }) {
  const tx = (fr: string, en: string) => (lang === "en" ? en : fr)
  const [cart, setCart] = useState<PracticeLine[] | null>(null)
  const [bad, setBad] = useState(false)
  const [sent, setSent] = useState(false)
  // The cart is in the browser: read after the first render.
  useEffect(() => setCart(readCart()), [])

  const to = (where: PracticePage) => `${PRACTICE}${where === "home" ? "" : `/${where}`}?lang=${lang}`
  const take = async (file: File | undefined) => {
    if (!file) return
    const text = await file.text()
    if (readPracticeFile(text).length === 0) return setBad(true)
    sessionStorage.setItem(CART, text)
    window.location.assign(to("cart"))
  }
  const send = () => {
    sessionStorage.removeItem(CART)
    setCart([])
    setSent(true)
  }
  const links: [PracticePage, string][] = [
    ["home", tx("Accueil", "Home")],
    ["import", tx("Commande par fichier", "Order by file")],
    ["cart", `${tx("Panier", "Cart")} (${cart?.length ?? 0})`],
  ]

  return (
    <div lang={lang} data-testid="practice" className="min-h-screen bg-[#f4f6f8] text-[17px] leading-7 text-[#1c2430] [color-scheme:light]">
      <p className="bg-[#ffe9a8] px-5 py-2 text-center text-[15px] font-semibold">{tx("Site d'essai. Rien n'est commandé.", "Practice site. Nothing is ordered.")}</p>
      <header className="bg-[#17324d] text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-8 gap-y-1 px-5 py-3">
          <p className="text-2xl font-bold">{tx("Grossiste A", "Wholesaler A")}</p>
          <nav aria-label={tx("Site d'essai", "Practice site")} className="flex flex-wrap gap-x-6">
            {links.map(([id, name]) => (
              // A full page load, as on most of these sites.
              <a key={id} href={to(id)} data-testid={`practice-${id}`} aria-current={id === page ? "page" : undefined} className="inline-flex min-h-11 items-center underline-offset-8 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white aria-[current]:underline">{name}</a>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 pb-72 pt-8">
        {page === "home" && (
          <>
            <h1 className="text-3xl font-bold">{tx("Bonjour", "Hello")}</h1>
            <p className="mt-3">{tx("Ce site imite celui d'un grossiste. Pour commander, ouvrez « Commande par fichier ».", "This site stands in for a wholesaler's. To order, open “Order by file”.")}</p>
          </>
        )}
        {page === "import" && (
          <>
            <h1 className="text-3xl font-bold">{tx("Commande par fichier", "Order by file")}</h1>
            <p className="mb-5 mt-3">{tx("Envoyez votre commande dans un fichier.", "Send your order as a file.")}</p>
            {/* Drawn once the page can hear it, or a file given early would be lost. */}
            {cart !== null && (
              <label data-testid="practice-pick" className={BUTTON}>
                {tx("Choisir le fichier", "Choose the file")}
                <input type="file" name="orderfile" accept=".csv,.txt" className="sr-only" onChange={(e) => void take(e.target.files?.[0])} />
              </label>
            )}
            {bad && <p role="alert" data-testid="practice-bad" className="mt-4 font-semibold">{tx("Ce fichier n'a aucun produit lisible.", "This file has no product the site can read.")}</p>}
          </>
        )}
        {page === "cart" && cart !== null && (
          <>
            <h1 className="text-3xl font-bold">{sent ? tx("Essai terminé", "Practice finished") : tx("Votre panier", "Your cart")}</h1>
            {sent && <p role="status" data-testid="practice-sent" className="mt-3">{tx("Rien n'a été commandé. Revenez dans SentrIA et appuyez sur « C'est commandé ».", "Nothing was ordered. Go back to SentrIA and press “I ordered it”.")}</p>}
            {!sent && cart.length === 0 && <p className="mt-3">{tx("Il est vide.", "It is empty.")}</p>}
            {cart.length > 0 && (
              <>
                <table className="mt-5 w-full border border-[#d6dde4] bg-white text-left">
                  <thead className="bg-[#e9eef3] text-[15px]">
                    <tr>
                      <th className="px-3 py-2.5 sm:px-5">{tx("Code", "Code")}</th>
                      <th className="px-3 py-2.5 sm:px-5">{tx("Produit", "Product")}</th>
                      <th className="px-3 py-2.5 text-right sm:px-5">{tx("Boîtes", "Boxes")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cart.map((line) => (
                      <tr key={line.code} data-testid="practice-line" className="border-t border-[#d6dde4]">
                        <td className="break-all px-3 py-2.5 sm:px-5">{line.code}</td>
                        <td className="px-3 py-2.5 sm:px-5">{line.name}</td>
                        <td className="px-3 py-2.5 text-right font-bold sm:px-5">{line.qty}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <button type="button" data-testid="practice-send" onClick={send} className={`mt-5 ${BUTTON}`}>{tx("Envoyer la commande", "Send the order")}</button>
              </>
            )}
          </>
        )}
      </main>
    </div>
  )
}
