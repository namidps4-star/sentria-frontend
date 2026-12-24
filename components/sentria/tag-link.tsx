"use client"

import { useCallback, useEffect, useState } from "react"

import { monthEnd, shortDate, typeMonth } from "@/lib/gs1"
import { useTx } from "@/lib/i18n"
import { Check } from "@/lib/icons"
import { AT_ONCE, boxCount, fetchPiles, fetchScanLines, problemWords, undoPile, type Pile, type ScanLine } from "@/lib/rfid"
import { recentScans, type Recent } from "@/lib/scan"
import { cn } from "@/lib/utils"
import { MAIN } from "./inventory-view"
import { RING } from "./order-row"
import { ProductSearch } from "./product-search"
import { ReadPile, type Chosen } from "./tag-pile"
import { LINK } from "./tag-reader-box"

/* Labelling (PH-RFID): choose the product, stick a new label on each box of the pile, read the pile. It is kept only when
 * the reader saw exactly as many new labels as there are boxes. Labels that already have a product are the boxes next to
 * it: they are left alone. */

const FIELD = `h-12 w-full rounded-2xl border border-border bg-background px-3 text-base font-semibold ${RING}`

export function TagLink() {
  const tx = useTx()
  const [chosen, setChosen] = useState<Chosen | null>(null)
  const [piles, setPiles] = useState<Pile[]>([])
  const [done, setDone] = useState<Pile | null>(null)
  const [sure, setSure] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const answer = await fetchPiles()
    if (answer.ok) setPiles(answer.body.piles)
  }, [])
  useEffect(() => { void load() }, [load])

  const undo = async (pile: Pile) => {
    setSure(null)
    setError(null)
    const answer = await undoPile(pile.id)
    if (!answer.ok && answer.code !== "pile_unknown") setError(answer.code)
    if (done?.id === pile.id) setDone(null)
    await load()
  }

  if (chosen)
    return <ReadPile chosen={chosen} onCancel={() => setChosen(null)} onKept={(pile) => { setChosen(null); setDone(pile); setPiles((all) => [pile, ...all.filter((one) => one.id !== pile.id)]) }} />

  return (
    <div data-testid="tag-link">
      {done && (
        <p role="status" data-testid="pile-kept" className="mb-6 flex items-center gap-2 rounded-2xl bg-[var(--tag-success-bg)] px-4 py-3 text-[15px] font-semibold text-[var(--tag-success-fg)]">
          <Check className="h-5 w-5 shrink-0" aria-hidden="true" />
          {tx(`${boxCount(done.boxes, tx)} de ${done.product} : c'est enregistré.`, `${boxCount(done.boxes, tx)} of ${done.product}: saved.`)}
        </p>
      )}
      <Choose key={done?.id} onChoose={setChosen} />
      {error && <p role="alert" className="mt-5 rounded-2xl bg-[var(--tag-critical-bg)] px-4 py-3 text-sm font-medium text-[var(--tag-critical-fg)]">{problemWords(error, tx)}</p>}
      {piles.length > 0 && (
        <section className="mt-10" data-testid="piles">
          <h3 className="font-heading text-xl font-semibold">{tx("Piles étiquetées ces 7 derniers jours", "Piles labelled in the last 7 days")}</h3>
          <ul className="mt-2">
            {piles.map((pile) => (
              <li key={pile.id} data-testid="pile" className="flex flex-wrap items-center justify-between gap-x-4 border-t border-border py-1.5 text-[15px]">
                <span className="min-w-0 break-words"><strong>{pile.product}</strong><span className="text-muted-foreground"> · {boxCount(pile.boxes, tx)}{pile.batch && ` · Lot ${pile.batch}`}{pile.expiry && ` · ${shortDate(pile.expiry)}`}</span></span>
                {sure === pile.id
                  ? <button type="button" data-testid="pile-undo-sure" onClick={() => void undo(pile)} className={`${LINK} text-destructive`}>{tx("Oui, délier ces étiquettes", "Yes, unlink these labels")}</button>
                  : <button type="button" data-testid="pile-undo" onClick={() => setSure(pile.id)} aria-label={tx(`Annuler ${pile.product}`, `Undo ${pile.product}`)} className={LINK}>{tx("Annuler", "Undo")}</button>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

/* ---- which product ---- */

function Choose({ onChoose }: { onChoose: (chosen: Chosen) => void }) {
  const tx = useTx()
  const [scans, setScans] = useState<Recent[]>([])
  const [open, setOpen] = useState<{ id: string; lines: ScanLine[] } | null>(null)
  const [product, setProduct] = useState<string | null>(null)
  const [batch, setBatch] = useState("")
  const [month, setMonth] = useState("")
  const [boxes, setBoxes] = useState("")

  useEffect(() => { void recentScans().then((r) => Array.isArray(r) && setScans(r)) }, [])
  const count = /^\d{1,3}$/.test(boxes) ? Number(boxes) : 0
  const expiry = monthEnd(month)
  const halfTyped = month !== "" && !expiry
  // No box has a lot this long: the reader typed a label in the field.
  const badLot = batch.trim().length > 20
  const see = async (id: string) => {
    if (open?.id === id) return setOpen(null)
    const answer = await fetchScanLines(id)
    if (answer.ok) setOpen(answer.body)
  }

  return (
    <div className="grid gap-x-10 gap-y-9 md:grid-cols-2">
      <section>
        <h2 className="font-heading text-xl font-semibold">{tx("Des boîtes déjà en rayon", "Boxes already on the shelf")}</h2>
        <p className="mt-1 text-[15px] leading-6">{tx("Prenez une pile : même produit, même lot, même date.", "Take one pile: same product, same lot, same date.")}</p>
        {product === null ? (
          <ProductSearch id="product" onPick={setProduct} />
        ) : (
          <form className="mt-4 grid gap-4" onSubmit={(e) => { e.preventDefault(); if (count && !halfTyped && !badLot) onChoose({ name: product, batch: batch.trim() || null, expiry, boxes: count, what: { product, batch: batch.trim() || null, expiry } }) }}>
            <p className="flex flex-wrap items-center justify-between gap-x-4"><strong data-testid="product-chosen" className="min-w-0 break-words text-lg">{product}</strong><button type="button" onClick={() => setProduct(null)} className={`${LINK} text-sm`}>{tx("Changer", "Change")}</button></p>
            <div className="grid grid-cols-3 gap-3">
              <label className="grid content-start gap-1.5 text-sm font-medium">{tx("Boîtes", "Boxes")}<input data-testid="pile-boxes" value={boxes} autoFocus inputMode="numeric" autoComplete="off" onChange={(e) => setBoxes(e.target.value.replace(/\D/g, "").slice(0, 3))} className={cn(FIELD, "tabular-nums")} /></label>
              <label className="grid content-start gap-1.5 text-sm font-medium">Lot<input data-testid="pile-lot" value={batch} maxLength={40} autoComplete="off" aria-invalid={badLot} onChange={(e) => setBatch(e.target.value)} className={cn(FIELD, badLot && "border-destructive")} /></label>
              <label className="grid content-start gap-1.5 text-sm font-medium">{tx("Péremption", "Expiry")}<input data-testid="pile-expiry" value={month} inputMode="numeric" autoComplete="off" placeholder={tx("MM/AAAA", "MM/YYYY")} aria-invalid={halfTyped} onChange={(e) => setMonth(typeMonth(e.target.value))} className={cn(FIELD, "tabular-nums")} /></label>
            </div>
            <p className="text-sm text-muted-foreground">{count > AT_ONCE ? tx(`Au plus ${AT_ONCE} boîtes par pile. Faites-en deux.`, `At most ${AT_ONCE} boxes in a pile. Make two.`) : tx("Comptez les boîtes à la main, une fois. Le lot et la date sont utiles mais pas obligatoires.", "Count the boxes by hand, once. The lot and the date help but are not required.")}</p>
            <button type="submit" data-testid="pile-go" disabled={!count || count > AT_ONCE || halfTyped || badLot} className={`${MAIN} justify-self-start`}>{tx("Continuer", "Continue")}</button>
          </form>
        )}
      </section>

      <section>
        <h2 className="font-heading text-xl font-semibold">{tx("Une livraison scannée au téléphone", "A delivery scanned with a phone")}</h2>
        {scans.length === 0
          ? <p className="mt-1 max-w-[46ch] text-[15px] leading-6">{tx("Scannez la livraison dans l'onglet Réception. Ses lignes arrivent ici, avec le lot et la date déjà remplis.", "Scan the delivery in the Receiving check tab. Its lines come here, with the lot and date already filled in.")}</p>
          : (
            <ul className="mt-3">
              {scans.map((scan) => (
                <li key={scan.id} className="border-t border-border py-1.5">
                  <button type="button" data-testid="scan-open" aria-expanded={open?.id === scan.id} onClick={() => void see(scan.id)} className={`${LINK} text-left text-[15px]`}>
                    {new Date(scan.created_at).toLocaleString(tx("fr-FR", "en-GB"), { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}, {boxCount(scan.boxes, tx)}
                  </button>
                  {open?.id === scan.id && (
                    <ul className="pb-2">
                      {open.lines.map((line) => {
                        const left = line.quantity - line.labelled
                        return (
                          <li key={line.line_key} data-testid="scan-line" className="flex items-center justify-between gap-4 py-1.5 text-[15px]">
                            <span className="min-w-0 break-words"><strong>{line.product ?? `Code ${line.code}`}</strong><span className="block text-sm text-muted-foreground">{line.batch ? `Lot ${line.batch}` : tx("Sans lot", "No lot")}{line.expiry && ` · ${shortDate(line.expiry)}`} · {tx(`${line.labelled} sur ${line.quantity} étiquetées`, `${line.labelled} of ${line.quantity} labelled`)}</span></span>
                            {!line.product ? <span className="shrink-0 text-sm">{tx("Cherchez-le par son nom", "Search it by name")}</span>
                              : left > 0 ? <button type="button" data-testid="scan-line-go" onClick={() => onChoose({ name: line.product!, batch: line.batch, expiry: line.expiry, boxes: Math.min(left, AT_ONCE), what: { scan_id: scan.id, line_key: line.line_key } })} className={`${LINK} shrink-0`}>{tx("Étiqueter", "Label")}</button>
                              : <Check className="h-5 w-5 shrink-0" aria-label={tx("Fini", "Done")} />}
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          )}
      </section>
    </div>
  )
}
