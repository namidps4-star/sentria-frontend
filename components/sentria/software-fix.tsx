"use client"

import { useState } from "react"

import { useTx } from "@/lib/i18n"
import { ArrowUpRight } from "@/lib/icons"
import { OTHER, SOFTWARES, tabOf, useSoftware, writeSoftware, type Counted, type Software } from "@/lib/software-link"
import { cn } from "@/lib/utils"
import { RING } from "./order-row"

/* One button from a wrong figure to that product in the pharmacy's own software (PH-FIX). The first time, one tap says
 * which software it is. It opens in the same tab each time, so one sign-in is enough; `rel="noopener"` would make a new tab
 * every time. The product's name is copied too: a sign-in on the way loses the page. */

export function SoftwareFix({ product, counted, tone = "light", className }: {
  product: string
  counted: Counted
  /** "lime" is the "Do this now" box of an alert, "light" the page itself. */
  tone?: "light" | "lime"
  className?: string
}) {
  const tx = useTx()
  const kept = useSoftware()
  const software = SOFTWARES.find((s) => s.id === kept)
  const [copied, setCopied] = useState<boolean | null>(null)
  const [asking, setAsking] = useState(false)
  const main = cn(`inline-flex items-center justify-center gap-1.5 py-2 transition-opacity hover:opacity-90 ${RING}`, tone === "lime" ? "min-h-14 w-full bg-sidebar px-3 text-center text-base font-semibold tracking-tight text-sidebar-foreground" : "min-h-11 rounded-full bg-brand px-5 text-sm font-bold text-brand-foreground")

  const go = async (id: string) => {
    writeSoftware(id)
    setAsking(false)
    try {
      await navigator.clipboard.writeText(product)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }
  const link = (s: Software, words: string) => (
    <a key={s.id} href={s.link(product)} target={tabOf(s)} referrerPolicy="no-referrer" data-testid="software-open" onClick={() => void go(s.id)} className={main}>{words}<ArrowUpRight className="h-4 w-4" aria-hidden="true" /></a>
  )

  const figure = String(counted).replace(".", tx(",", "."))
  const type = counted === null
    ? tx("Comptez les boîtes, puis tapez le bon chiffre.", "Count the boxes, then type the right number.")
    : counted === undefined ? tx("Corrigez le chiffre.", "Correct the number.") : tx(`Tapez ${figure}.`, `Type ${figure}.`)
  const find = software
    ? copied
      ? tx("Le produit ne s'affiche pas ? Collez son nom dans la recherche : il est copié.", "The product does not show? Paste its name in the search: it is copied.")
      : tx("Le produit ne s'affiche pas ? Tapez son nom dans la recherche.", "The product does not show? Type its name in the search.")
    : copied
      ? tx("Nom copié. Collez-le dans la recherche de votre logiciel.", "Name copied. Paste it in your software's search.")
      : tx("Le nom n'a pas pu être copié. Tapez-le dans la recherche de votre logiciel.", "The name could not be copied. Type it in your software's search.")

  if (asking) {
    return (
      <div data-testid="software-fix" role="group" aria-label={tx("Votre logiciel", "Your software")} className={className}>
        <p className="text-[15px] font-semibold leading-6">{tx("Quel est votre logiciel ?", "Which software do you use?")}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {SOFTWARES.map((s) => link(s, s.name))}
          <button type="button" data-testid="software-other" onClick={() => void go(OTHER)} className={main}>{tx("Un autre", "Another one")}</button>
        </div>
      </div>
    )
  }

  return (
    <div data-testid="software-fix" className={className}>
      {software
        ? link(software, copied === null ? tx(`Corriger dans ${software.name}`, `Correct it in ${software.name}`) : tx("Rouvrir le produit", "Open the product again"))
        : <button type="button" data-testid={kept ? "software-copy" : "software-ask"} onClick={() => (kept ? void go(OTHER) : setAsking(true))} className={main}>{kept ? tx("Copier le nom du produit", "Copy the product name") : tx("Corriger dans mon logiciel", "Correct it in my software")}</button>}
      {copied !== null && (
        <div className="mt-2">
          {software && <p data-testid="software-stay" className="mb-1.5 text-sm font-medium leading-6">{tx(`${software.name} a demandé de vous connecter ? Connectez-vous et laissez l'onglet ouvert. Puis revenez ici et cliquez sur «\u00a0Rouvrir le produit\u00a0».`, `Did ${software.name} ask you to sign in? Sign in and leave that tab open. Then come back here and click "Open the product again".`)}</p>}
          <p role="status" data-testid="software-said" className="text-sm font-medium leading-6">{software ? <><strong>{type}</strong> {find}</> : <>{find} <strong>{type}</strong></>}</p>
          <button type="button" data-testid="software-change" onClick={() => setAsking(true)} className={`min-h-11 rounded-md text-sm font-semibold underline underline-offset-4 ${RING}`}>{tx("Changer de logiciel", "Change software")}</button>
        </div>
      )}
    </div>
  )
}
