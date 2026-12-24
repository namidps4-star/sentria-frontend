"use client"

import { useEffect, useState } from "react"

import { monthEnd, shortDate, typeMonth } from "@/lib/gs1"
import { AlertTriangle, Check, Minus, Plus, Search } from "@/lib/icons"
import { findProducts, type Read } from "@/lib/scan"
import { cn } from "@/lib/utils"

/* One box, just read (PH-SCAN): which product, its lot and date, how many like it. One scan does a whole pile. */

export type Sheet = {
  code: string
  /** null while SentrIA is asked, "" when nobody has named this code yet. */
  product: string | null
  batch: string
  /** From the square code (ISO), or typed (MM/YYYY). */
  expiry: string
  square: boolean
  /** Boxes of this product, lot and date already in the list. */
  already: number
  /** What the photos of this box said so far: one can show the name, the next the lot. */
  read?: Read & { shots: number; photo: string }
}
export type Saved = { product: string; batch: string | null; expiry: string | null; quantity: number; named: boolean }

type Tx = (fr: string, en: string) => string

const field = "h-12 w-full rounded-2xl border border-border bg-background px-3 text-base font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
const main = "inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-brand px-6 text-base font-extrabold text-brand-foreground disabled:opacity-50"

/** The first time only: SentrIA keeps the answer. */
function WhichProduct({ token, code, read, tx, onHand, onPick, onSkip }: { onHand: (on: boolean) => void; token: string; code: string; read?: Read; tx: Tx; onPick: (name: string) => void; onSkip: () => void }) {
  const [typed, setTyped] = useState("")
  const [found, setFound] = useState<string[]>([])
  const words = typed.trim()

  useEffect(() => {
    let alive = true
    const wait = setTimeout(async () => {
      const names = words.length < 2 ? [] : await findProducts(token, words)
      if (alive) setFound(names)
    }, 250)

    return () => {
      alive = false
      clearTimeout(wait)
    }
  }, [token, words])

  return (
    <div className="grid gap-3" data-testid="scan-which">
      <div>
        <h2 className="font-heading text-2xl font-bold">{tx("C'est quel produit ?", "Which product is this?")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{tx("Une seule fois. SentrIA s'en souvient.", "Only once. SentrIA will remember it.")} <span className="tabular-nums">{code}</span></p>
      </div>
      {read && (read.batch || read.printed) && (
        <p role="status" data-testid="scan-read-found" className="rounded-2xl bg-muted px-4 py-3 text-base font-semibold">
          {tx("Lu :", "Read:")} {[read.batch && tx(`lot ${read.batch}`, `lot ${read.batch}`), read.printed && tx(`date ${read.printed}`, `date ${read.printed}`)].filter(Boolean).join(", ")}
          <span className="block text-sm font-medium text-muted-foreground">{tx("Choisissez le nom, puis vérifiez.", "Pick the name, then check.")}</span>
        </p>
      )}
      {!words && read?.name && (
        <ul className="grid gap-2" data-testid="scan-read-names">
          {[...read.names, ...(read.names.length ? [] : [read.name])].map((name) => (
            <li key={name}><button type="button" data-testid="scan-read-name" onClick={() => onPick(name)} className="min-h-12 w-full rounded-2xl bg-muted px-4 py-3 text-left text-base font-semibold">{name}</button></li>
          ))}
        </ul>
      )}
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-muted-foreground" aria-hidden="true" />
        <input data-testid="scan-search" onFocus={() => onHand(true)} value={typed} maxLength={80} autoComplete="off" onChange={(e) => setTyped(e.target.value)} placeholder={tx("Les premières lettres du nom", "The first letters of the name")} aria-label={tx("Nom du produit", "Product name")} className={cn(field, "pl-11")} />
      </label>
      <ul className="grid">
        {found.map((name) => (
          <li key={name} className="border-b border-border">
            <button type="button" data-testid="scan-pick" onClick={() => onPick(name)} className="min-h-12 w-full py-3 text-left text-base font-semibold">{name}</button>
          </li>
        ))}
        {words.length >= 2 && !found.some((n) => n.toLowerCase() === words.toLowerCase()) && (
          <li>
            <button type="button" data-testid="scan-use-typed" onClick={() => onPick(words)} className="min-h-12 w-full py-3 text-left text-base">
              {tx("Garder", "Use")} <strong>{words}</strong>
            </button>
          </li>
        )}
      </ul>
      <button type="button" data-testid="scan-skip-name" onClick={onSkip} className="min-h-12 text-sm font-semibold text-muted-foreground underline underline-offset-4">
        {tx("Je ne sais pas, continuer", "I don't know, go on")}
      </button>
    </div>
  )
}

export function BoxSheet({ token, sheet, today, tx, onHand, onSave, onClose }: { onHand: (on: boolean) => void; token: string; sheet: Sheet; today: string; tx: Tx; onSave: (box: Saved) => void; onClose: () => void }) {
  const [named, setNamed] = useState<string | null>(null)
  const [skipped, setSkipped] = useState(false)
  // What the person typed. It gives way to the square code when the camera finds it.
  const [batch, setBatch] = useState("")
  const [month, setMonth] = useState("")
  const [count, setCount] = useState("1")

  // Each new photo writes what it read into the two fields; what it did not read stays as it was.
  const [seen, setSeen] = useState(0)
  if (sheet.read && sheet.read.shots !== seen) {
    setSeen(sheet.read.shots)
    if (sheet.read.batch) setBatch(sheet.read.batch)
    if (sheet.read.expiry) setMonth(shortDate(sheet.read.expiry))
  }

  const product = named ?? sheet.product ?? ""

  if (sheet.product === "" && !named && !skipped) {
    return (
      <>
        <WhichProduct token={token} code={sheet.code} read={sheet.read} tx={tx} onHand={onHand} onPick={(name) => { setNamed(name); onHand(false) }} onSkip={() => { setSkipped(true); onHand(false) }} />
        <button type="button" data-testid="scan-cancel" onClick={onClose} className="mt-1 min-h-12 w-full text-sm font-semibold">{tx("Laisser cette boîte", "Leave this box")}</button>
      </>
    )
  }

  const lot = sheet.batch || batch.trim()
  // A box can print the day too: it is kept while the month is the one that was read.
  const readDay = sheet.read?.expiry && shortDate(sheet.read.expiry) === month ? sheet.read.expiry : null
  const expiry = sheet.expiry || readDay || monthEnd(month)
  const halfTyped = !sheet.expiry && month !== "" && !monthEnd(month)
  const expired = !!expiry && expiry < today
  const quantity = /^\d{1,4}$/.test(count) ? Number(count) : 0
  const step = (by: number) => setCount(String(Math.min(9999, Math.max(1, quantity + by))))

  return (
    <div className="grid gap-4" data-testid="scan-sheet" data-code={sheet.code}>
      <div>
        <h2 data-testid="scan-product" className="break-words font-heading text-2xl font-bold">{product || `Code ${sheet.code}`}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {sheet.square
            ? tx("Lu sur le code carré.", "Read from the square code.")
            : sheet.read ? tx("Lu sur la photo. Comparez avec la boîte.", "Read from the photo. Compare it with the box.")
              : tx("Montrez le lot et la date à la caméra, ou recopiez-les.", "Show the camera the lot and the date, or copy them.")}
        </p>
      </div>

      {sheet.read && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- a photo held in memory, not a file of the site */}
          <img data-testid="scan-read-photo" src={sheet.read.photo} alt={tx("La photo de la boîte", "The photo of the box")} className="max-h-56 w-full rounded-2xl object-contain" />
          {!sheet.read.batch && !lot && <p role="status" className="text-sm font-medium">{tx("Lot non lu. Reprenez une photo ou recopiez-le.", "Lot not read. Take another photo or copy it.")}</p>}
          {!sheet.read.expiry && !expiry && (
            <p role="status" data-testid="scan-read-unsure" className="text-sm font-medium">
              {sheet.read.printed
                ? tx(`Date imprimée : ${sheet.read.printed}. SentrIA n'est pas sûr. Tapez le mois et l'année.`, `Printed date: ${sheet.read.printed}. SentrIA is not sure. Type the month and the year.`)
                : tx("Date non lue. Reprenez une photo ou recopiez-la.", "Date not read. Take another photo or copy it.")}
            </p>
          )}
        </>
      )}

      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1.5 text-sm font-medium">
          {tx("Lot", "Lot")}
          {sheet.batch
            ? <strong data-testid="scan-lot" className="flex h-12 items-center break-all text-lg">{sheet.batch}</strong>
            : <input data-testid="scan-lot-typed" onFocus={() => onHand(true)} value={batch} maxLength={40} autoComplete="off" autoCapitalize="characters" onChange={(e) => setBatch(e.target.value)} className={field} />}
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          {tx("Péremption", "Expiry")}
          {sheet.expiry
            ? <strong data-testid="scan-expiry" className="flex h-12 items-center text-lg tabular-nums">{shortDate(sheet.expiry)}</strong>
            : <input data-testid="scan-expiry-typed" onFocus={() => onHand(true)} value={month} inputMode="numeric" autoComplete="off" placeholder={tx("MM/AAAA", "MM/YYYY")} aria-invalid={halfTyped} onChange={(e) => setMonth(typeMonth(e.target.value))} className={cn(field, "tabular-nums")} />}
        </label>
      </div>

      {expired && (
        <p role="alert" data-testid="scan-expired" className="flex items-center gap-2 rounded-2xl bg-[var(--tag-critical-bg)] px-4 py-3 text-sm font-bold text-[var(--tag-critical-fg)]">
          <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
          {tx("Déjà périmé. Mettez-le de côté.", "Already expired. Set it aside.")}
        </p>
      )}

      <div>
        <p className="text-sm font-medium" id="scan-count-label">
          {sheet.already ? tx(`Déjà ${sheet.already} dans la liste. Combien en plus ?`, `${sheet.already} already in the list. How many more?`) : tx("Combien de boîtes comme celle-ci ?", "How many boxes like this one?")}
        </p>
        <div className="mt-2 flex items-center justify-between gap-3">
          <button type="button" data-testid="scan-less" aria-label={tx("Une de moins", "One less")} disabled={quantity <= 1} onClick={() => step(-1)} className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-muted disabled:opacity-40"><Minus className="h-6 w-6" aria-hidden="true" /></button>
          <input data-testid="scan-count" aria-labelledby="scan-count-label" inputMode="numeric" value={count} onFocus={(e) => e.target.select()} onChange={(e) => setCount(e.target.value.replace(/\D/g, "").slice(0, 4))} className="h-14 w-28 rounded-2xl border border-border bg-background text-center font-heading text-3xl font-bold tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          <button type="button" data-testid="scan-more" aria-label={tx("Une de plus", "One more")} onClick={() => step(1)} className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-muted"><Plus className="h-6 w-6" aria-hidden="true" /></button>
        </div>
      </div>

      <div className="grid gap-1">
        <button type="button" data-testid="scan-save" disabled={!quantity || halfTyped} onClick={() => onSave({ product, batch: lot || null, expiry: expiry || null, quantity, named: !!named })} className={main}>
          <Check className="h-5 w-5" aria-hidden="true" />
          {quantity === 1 ? tx("Garder 1 boîte", "Save 1 box") : tx(`Garder ${quantity} boîtes`, `Save ${quantity} boxes`)}
        </button>
        <button type="button" data-testid="scan-cancel" onClick={onClose} className="min-h-12 text-sm font-semibold">{tx("Laisser cette boîte", "Leave this box")}</button>
      </div>
    </div>
  )
}
