"use client"

import { useId, useState } from "react"

import { useTx } from "@/lib/i18n"
import { ArrowUpRight } from "@/lib/icons"
import { NOT_ONLINE, cleanSoftware, linkFor, useSoftware, writeSoftware, type Counted } from "@/lib/software-link"
import { cn } from "@/lib/utils"
import { RING } from "./order-row"

/* One button from a wrong figure to the pharmacy's own software (PH-FIX): it copies the product's name and opens the
 * software in a new tab. The address is asked for once. Colours come from the box it sits in. */

const TEXT = `min-h-11 text-sm font-semibold underline underline-offset-4 rounded-md ${RING}`

export function SoftwareFix({ product, counted, tone = "light", className }: {
  product: string
  counted: Counted
  /** "lime" is the "Do this now" box of an alert, "light" the page itself. */
  tone?: "light" | "lime"
  className?: string
}) {
  const tx = useTx()
  const field = useId()
  const software = useSoftware()
  const [copied, setCopied] = useState<boolean | null>(null)
  const [asking, setAsking] = useState(false)
  const [address, setAddress] = useState("")
  const [bad, setBad] = useState(false)
  const online = software !== null && software !== NOT_ONLINE
  const main = cn(`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-5 py-2 text-sm font-bold transition-opacity hover:opacity-90 ${RING}`, tone === "lime" ? "bg-sidebar text-sidebar-foreground" : "bg-brand text-brand-foreground")

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(product)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }
  const save = (value: string | null) => {
    if (!value) return setBad(true)
    writeSoftware(value)
    setAsking(false)
    setBad(false)
    setAddress("")
    if (value !== NOT_ONLINE) window.open(linkFor(value, product), "_blank", "noopener,noreferrer")
  }

  const figure = String(counted).replace(".", tx(",", "."))
  const next = counted === null
    ? tx("Comptez les boîtes, puis tapez le bon chiffre dans votre logiciel.", "Count the boxes, then type the right number in your software.")
    : counted === undefined
    ? tx("Cherchez ce produit dans votre logiciel et corrigez le chiffre.", "Find this product in your software and correct the number.")
    : tx(`Cherchez ce produit dans votre logiciel et tapez ${figure}.`, `Find this product in your software and type ${figure}.`)

  return (
    <div data-testid="software-fix" className={className}>
      {!asking && (online
        ? <a href={linkFor(software, product)} target="_blank" rel="noopener noreferrer" data-testid="software-open" onClick={() => void copy()} className={main}>{tx("Corriger dans mon logiciel", "Correct it in my software")}<ArrowUpRight className="h-4 w-4" aria-hidden="true" /></a>
        : <button type="button" data-testid="software-open" onClick={() => { void copy(); if (software === null) setAsking(true) }} className={main}>{software === NOT_ONLINE ? tx("Copier le nom du produit", "Copy the product name") : tx("Corriger dans mon logiciel", "Correct it in my software")}</button>)}

      {asking && (
        <form className="grid max-w-md gap-2" onSubmit={(e) => { e.preventDefault(); save(cleanSoftware(address, product)) }}>
          <label htmlFor={field} className="text-[15px] font-semibold leading-6">{tx(`Une seule fois : cherchez «\u00a0${product}\u00a0» dans votre logiciel, puis collez ici l'adresse de la page.`, `Only once: search for "${product}" in your software, then paste the address of the page here.`)}</label>
          <input id={field} data-testid="software-address" value={address} autoFocus inputMode="url" autoComplete="off" spellCheck={false} aria-invalid={bad} placeholder="https://" onChange={(e) => { setAddress(e.target.value); setBad(false) }} className={cn(`h-12 w-full min-w-0 rounded-2xl border bg-background px-3 text-base text-foreground ${RING}`, bad ? "border-destructive" : "border-border")} />
          {bad && <p role="alert" data-testid="software-bad" className="text-sm font-semibold">{tx("Ce n'est pas une adresse. Copiez-la en haut de la page de votre logiciel.", "This is not an address. Copy it from the top of your software's page.")}</p>}
          <span className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <button type="submit" data-testid="software-save" className={main}>{tx("Enregistrer et ouvrir", "Save and open")}</button>
            <button type="button" onClick={() => { setAsking(false); setBad(false) }} className={TEXT}>{tx("Annuler", "Cancel")}</button>
          </span>
          <button type="button" data-testid="software-none" onClick={() => save(NOT_ONLINE)} className={`${TEXT} justify-self-start text-left`}>{tx("Mon logiciel ne s'ouvre pas dans un navigateur", "My software does not open in a browser")}</button>
        </form>
      )}

      {!asking && copied !== null && (
        <div className="mt-2">
          <p role="status" data-testid="software-said" className="text-sm font-medium leading-6">
            {copied ? tx("Nom copié.", "Name copied.") : tx("Le nom n'a pas pu être copié : tapez-le.", "The name could not be copied: type it.")} {next}
          </p>
          <button type="button" data-testid="software-change" onClick={() => setAsking(true)} className={TEXT}>{tx("Changer l'adresse", "Change the address")}</button>
        </div>
      )}
    </div>
  )
}
