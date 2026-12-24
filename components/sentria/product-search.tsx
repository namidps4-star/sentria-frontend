"use client"

import { useEffect, useState } from "react"

import { useTx } from "@/lib/i18n"
import { Search } from "@/lib/icons"
import { searchProducts } from "@/lib/rfid"
import { RING } from "./order-row"

/** Find a product of the pharmacy's own stock list by a few letters of its name (PH-RFID). */
export function ProductSearch({ id, onPick }: { id: string; onPick: (product: string) => void }) {
  const tx = useTx()
  const [typed, setTyped] = useState("")
  const [found, setFound] = useState<{ q: string; names: string[] }>({ q: "", names: [] })
  const q = typed.trim()

  useEffect(() => {
    if (q.length < 2) return
    let alive = true
    const timer = setTimeout(() => void searchProducts(q).then((names) => alive && setFound({ q, names })), 250)
    return () => { alive = false; clearTimeout(timer) }
  }, [q])

  return (
    <div className="mt-4">
      <label className="relative block">
        <span className="sr-only">{tx("Chercher un produit", "Search a product")}</span>
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input data-testid={`${id}-search`} value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} placeholder={tx("Chercher un produit", "Search a product")} className={`h-12 w-full rounded-2xl border border-border bg-background pl-11 pr-3 text-base font-semibold ${RING}`} />
      </label>
      {q.length > 1 && found.q === q && (found.names.length
        ? <ul className="mt-2">{found.names.slice(0, 8).map((name) => <li key={name} className="border-b border-border"><button type="button" data-testid={`${id}-pick`} onClick={() => onPick(name)} className={`min-h-11 w-full rounded-lg px-2 py-2 text-left text-[15px] font-semibold hover:bg-muted ${RING}`}>{name}</button></li>)}</ul>
        : <p data-testid={`${id}-none`} className="mt-3 text-sm">{tx("Aucun produit avec ce nom dans votre liste de stock.", "No product with that name on your stock list.")}</p>)}
    </div>
  )
}
