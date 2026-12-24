"use client"

import { useEffect, useState } from "react"

import { Camera, Check, Loader2, Search } from "@/lib/icons"
import { findProducts, type Read } from "@/lib/scan"
import { cn } from "@/lib/utils"
import { photoProblem, type PhotoState } from "./scan-photo"

/* A barcode SentrIA does not know yet (PH-SCAN): one photo of the front, one tap on Yes, and it is remembered. Typing the
 * name stays one tap away. Nothing is named without the person's tap. */

type Tx = (fr: string, en: string) => string

const field = "h-12 w-full rounded-2xl border border-border bg-background px-3 text-base font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
const main = "inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-brand px-6 text-base font-extrabold text-brand-foreground disabled:opacity-50"
const quiet = "min-h-12 w-full text-sm font-semibold underline underline-offset-4"

export function NameBox({ token, code, read, state, byHand, tx, onShoot, onRetake, onByHand, onPick, onSkip }: {
  token: string; code: string; read?: Read & { photo: string }; state: PhotoState; byHand: boolean; tx: Tx
  onShoot: () => void; onRetake: () => void; onByHand: () => void; onPick: (name: string) => void; onSkip: () => void
}) {
  if (byHand) return <TypeName token={token} code={code} read={read} tx={tx} onRetake={onRetake} onPick={onPick} onSkip={onSkip} />

  // The lot or the date can be read before the name is.
  const found = read && [read.batch && tx(`lot ${read.batch}`, `lot ${read.batch}`), read.printed && tx(`date ${read.printed}`, `date ${read.printed}`)].filter(Boolean).join(", ")
  const also = found ? <p data-testid="scan-read-found" className="text-sm font-medium">{tx("Lu aussi :", "Also read:")} {found}</p> : null

  if (read?.name) {
    const best = read.names[0] ?? read.name
    return (
      <div className="grid gap-3" data-testid="scan-which" data-step="check">
        {/* eslint-disable-next-line @next/next/no-img-element -- a photo held in memory, not a file of the site */}
        <img src={read.photo} alt={tx("La photo de la boîte", "The photo of the box")} className="max-h-44 w-full rounded-2xl object-contain" />
        <div role="status">
          <h2 className="font-heading text-2xl font-bold">{tx("C'est bien celui-ci ?", "Is it this one?")}</h2>
          <p data-testid="scan-read-name" className="mt-2 break-words text-xl font-bold">{best}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {read.names.length
              ? tx(`Écrit sur la boîte : ${read.name}. Vérifiez le dosage.`, `Printed on the box: ${read.name}. Check the strength.`)
              : tx("Ce nom n'est pas dans votre liste de stock.", "This name is not in your stock list.")}
          </p>
        </div>
        {also}
        <button type="button" data-testid="scan-name-yes" onClick={() => onPick(best)} className={main}><Check className="h-5 w-5" aria-hidden="true" />{tx("Oui", "Yes")}</button>
        <button type="button" data-testid="scan-name-other" onClick={onByHand} className={quiet}>{tx("Non, un autre", "No, another one")}</button>
      </div>
    )
  }

  const reading = state === "reading"
  return (
    <div className="grid gap-3" data-testid="scan-which" data-step="front">
      <div>
        <h2 className="font-heading text-2xl font-bold">{tx("Nouvelle boîte", "New box")}</h2>
        <p className="mt-1 text-base leading-6">{tx("SentrIA ne connaît pas encore ce code. Montrez le devant de la boîte.", "SentrIA does not know this barcode yet. Show the front of the box.")}</p>
        <p className="mt-1 text-sm tabular-nums text-muted-foreground">{code}</p>
      </div>
      {typeof state === "object"
        ? <p role="alert" data-testid="scan-name-problem" className="text-sm font-medium">{photoProblem(state.problem, true, tx)}</p>
        : read && !reading && <p role="alert" data-testid="scan-name-problem" className="text-sm font-medium">{tx("Nom non lu. Montrez le devant, plus près.", "Name not read. Show the front, closer.")}</p>}
      {also}
      <button type="button" data-testid="scan-photo" onClick={onShoot} disabled={reading} className={main}>
        {reading ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <Camera className="h-5 w-5" aria-hidden="true" />}
        {reading ? tx("SentrIA lit le nom…", "Reading the name…") : tx("Prendre la photo", "Take one photo")}
      </button>
      <button type="button" data-testid="scan-by-hand" onClick={onByHand} className={quiet}>{tx("Écrire le nom", "Type the name instead")}</button>
    </div>
  )
}

function TypeName({ token, code, read, tx, onRetake, onPick, onSkip }: { token: string; code: string; read?: Read; tx: Tx; onRetake: () => void; onPick: (name: string) => void; onSkip: () => void }) {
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

  // What the photo said comes first, until the person types.
  const near = read?.name ? [...new Set([...read.names, read.name])] : []

  return (
    <div className="grid gap-3" data-testid="scan-which" data-step="type">
      <div>
        <h2 className="font-heading text-2xl font-bold">{tx("C'est quel produit ?", "Which product is this?")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{tx("Une seule fois. SentrIA s'en souvient.", "Only once. SentrIA will remember it.")} <span className="tabular-nums">{code}</span></p>
      </div>
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-muted-foreground" aria-hidden="true" />
        <input data-testid="scan-search" value={typed} maxLength={80} autoComplete="off" onChange={(e) => setTyped(e.target.value)} placeholder={tx("Les premières lettres du nom", "The first letters of the name")} aria-label={tx("Nom du produit", "Product name")} className={cn(field, "pl-11")} />
      </label>
      <ul className="grid">
        {(words ? found : near).map((name) => (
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
      <button type="button" data-testid="scan-retake" onClick={onRetake} className={quiet}>{tx("Prendre une photo", "Take a photo")}</button>
      <button type="button" data-testid="scan-skip-name" onClick={onSkip} className={cn(quiet, "text-muted-foreground")}>{tx("Je ne sais pas, continuer", "I don't know, go on")}</button>
    </div>
  )
}
