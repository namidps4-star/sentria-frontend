"use client"

import { useId, useRef, useState } from "react"

import { Check, FileUp } from "@/lib/icons"
import { useTx, type Tx } from "@/lib/i18n"
import { knownSite } from "@/lib/order-file"
import { type Column, type Example, type ExampleProblem, isComplete, type Kind, type OrderFormat, readExample } from "@/lib/order-format"
import { cn } from "@/lib/utils"
import { CHIP, FIELD, FLAT_LINK, LIME } from "./cart-parts"
import { RING } from "./order-row"

const kinds = (tx: Tx): [Kind, string][] => [
  ["short", tx("Code à 7 chiffres (CIP)", "7-digit code (CIP)")],
  ["long", tx("Code-barres (13 chiffres)", "Barcode (13 digits)")],
  ["name", tx("Nom du produit", "Product name")],
  ["qty", tx("Nombre de boîtes", "Number of boxes")],
  ["same", tx("Toujours comme l'exemple", "Always as in the example")],
  ["empty", tx("Laisser vide", "Leave empty")],
]
const problems = (tx: Tx): Record<ExampleProblem, string> => ({
  excel: tx("C'est un fichier Excel. Prenez l'exemple CSV ou TXT du site, ou enregistrez celui-ci en CSV.", "This is an Excel file. Take the site's CSV or TXT example, or save this one as CSV."),
  big: tx("Ce fichier est trop gros pour un exemple.", "This file is too big for an example."),
  columns: tx("SentrIA ne trouve pas de colonnes dans ce fichier. Prenez l'exemple que le site propose.", "SentrIA finds no columns in this file. Take the example the site offers."),
})

/** The order file a wholesaler's site takes: shown its example once, SentrIA writes every order that way. */
export function WholesalerFile({ name, site, file, onChange }: { name: string; site: string | null; file: OrderFormat | null; onChange: (file: OrderFormat | null) => void }) {
  const tx = useTx()
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [read, setRead] = useState<Example | null>(null)
  const [problem, setProblem] = useState<ExampleProblem | null>(null)
  const known = Boolean(knownSite(site))

  const open = async (chosen: File | undefined) => {
    if (!chosen) return
    const found = readExample(new Uint8Array(await chosen.arrayBuffer()), chosen.name)
    setProblem(typeof found === "string" ? found : null)
    setRead(typeof found === "string" ? null : found)
  }
  const set = (at: number, kind: Kind) =>
    setRead((now) => now && { ...now, format: { ...now.format, columns: now.format.columns.map((c, i): Column => (i === at ? { title: c.title, kind, ...(kind === "same" ? { same: now.sample[i] } : {}) } : c)) } })

  if (known || (file && !read))
    return (
      <div data-testid="file-ready" className="mt-3 text-[15px]">
        <p className="flex items-center gap-2 font-semibold"><Check className="h-4 w-4 shrink-0" aria-hidden="true" />{tx("Fichier de commande prêt", "Order file ready")}</p>
        {!known && <button type="button" data-testid="file-forget" onClick={() => onChange(null)} aria-label={tx(`Retirer le fichier de commande de ${name}`, `Remove the order file of ${name}`)} className={FLAT_LINK}>{tx("Retirer", "Remove")}</button>}
      </div>
    )

  const complete = read !== null && isComplete(read.format.columns)
  return (
    <div className="mt-3 text-[15px] leading-6">
      {!read && (
        <>
          <input ref={input} type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" data-testid="file-input" className="hidden" tabIndex={-1} aria-hidden="true" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = "" }} />
          <button type="button" data-testid="file-add" onClick={() => input.current?.click()} aria-describedby={`${id}-why`} className={cn(CHIP, "w-full")}><FileUp className="h-4 w-4" aria-hidden="true" />{tx("Exemple de fichier de commande", "Example order file")}</button>
          <p id={`${id}-why`} className="mt-2 text-sm text-muted-foreground">{tx("Son site prend un fichier ? Donnez-lui son exemple une fois, SentrIA remplit les suivants.", "Does its site take a file? Give its example once, SentrIA fills in the next ones.")}</p>
        </>
      )}
      {problem && <p role="alert" data-testid="file-problem" className="mt-2 text-sm text-destructive">{problems(tx)[problem]}</p>}
      {read && (
        <div data-testid="file-columns" role="group" aria-label={tx("Les colonnes du fichier", "The columns of the file")}>
          <p className="font-semibold">{tx("Est-ce juste ?", "Is this right?")}</p>
          <ul className="mt-1">
            {read.format.columns.map((c, i) => (
              <li key={i} className="border-b border-border py-3">
                <label htmlFor={`${id}-${i}`} className="block break-words font-medium">{c.title || tx(`Colonne ${i + 1}`, `Column ${i + 1}`)}</label>
                {read.sample[i] && <p className="break-words text-sm text-muted-foreground">{tx(`Exemple : ${read.sample[i]}`, `Example: ${read.sample[i]}`)}</p>}
                <select id={`${id}-${i}`} data-testid="file-kind" value={c.kind} onChange={(e) => set(i, e.target.value as Kind)} className={cn(FIELD, "mt-1.5 w-full px-3 text-[15px]", RING)}>
                  {kinds(tx).filter(([kind]) => kind !== "same" || read.sample[i]).map(([kind, words]) => <option key={kind} value={kind}>{words}</option>)}
                </select>
              </li>
            ))}
          </ul>
          {!complete && <p role="status" data-testid="file-incomplete" className="mt-3 text-sm">{tx("Il faut une colonne pour le code du produit et une seule pour le nombre de boîtes.", "It needs a column for the product's code, and only one for the number of boxes.")}</p>}
          <div className="mt-3 flex flex-wrap gap-1.5">
            <button type="button" data-testid="file-right" disabled={!complete} onClick={() => { onChange(read.format); setRead(null) }} className={cn(CHIP, LIME, "flex-1")}>{tx("C'est juste", "It is right")}</button>
            <button type="button" data-testid="file-cancel" onClick={() => setRead(null)} className={CHIP}>{tx("Annuler", "Cancel")}</button>
          </div>
        </div>
      )}
    </div>
  )
}
