"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { useTx } from "@/lib/i18n"
import { ClipboardCheck, Upload } from "@/lib/icons"
import { checkReceiving, raiseReceivingAlerts, readSaved, writeSaved, type Saved } from "@/lib/receiving"
import { cn } from "@/lib/utils"
import { ReceivingPage, type Mode } from "./receiving-page"
import { ScanDesk } from "./scan-desk"

/* The goods-receiving check (PH-RECEIVE). The pharmacy sends the file from its
 * own stock system and sees only the rows to look at against the box. What
 * staff have looked at is kept in the browser (see lib/receiving.ts); the API
 * saves nothing. The page itself is receiving-page.tsx. */

const VIEW_KEY = "sentria_receiving_view"

export function ReceivingView() {
  const tx = useTx()
  const [saved, setSaved] = useState<Saved | null>(null)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>("list")
  const input = useRef<HTMLInputElement>(null)
  // The file itself, only until the page is left: raising alerts sends it again.
  const [file, setFile] = useState<File | null>(null)
  const [raising, setRaising] = useState(false)
  // A phone is scanning: the file is not offered meanwhile.
  const [phoneOn, setPhoneOn] = useState(false)

  useEffect(() => {
    setSaved(readSaved())
    try {
      // Anything else, the board of before included, is the list.
      const m = window.localStorage.getItem(VIEW_KEY)
      if (m === "grid" || m === "focus") setMode(m)
    } catch {
      /* the default view */
    }
    setReady(true)
  }, [])

  const update = useCallback((next: Saved | null) => {
    setSaved(next)
    writeSaved(next)
  }, [])

  const tick = useCallback(
    (id: string, date?: string) => {
      setSaved((current) => {
        if (!current) return current
        const next = { ...current, ticks: { ...current.ticks, [id]: { at: Date.now(), ...(date ? { date } : {}) } } }
        writeSaved(next)
        return next
      })
    },
    []
  )

  const untick = useCallback((id: string) => {
    setSaved((current) => {
      if (!current) return current
      const { [id]: _removed, ...rest } = current.ticks
      void _removed
      const next = { ...current, ticks: rest }
      writeSaved(next)
      return next
    })
  }, [])

  const pick = (m: Mode) => {
    setMode(m)
    try {
      window.localStorage.setItem(VIEW_KEY, m)
    } catch {
      /* not kept */
    }
  }

  async function onFile(chosen: File | undefined) {
    if (!chosen) return
    setBusy(true)
    setError(null)

    const result = await checkReceiving(chosen, tx("fr", "en") as "fr" | "en")

    setBusy(false)

    if (!result.ok) {
      setError(result.message)
      return
    }

    setFile(chosen)
    update({ name: chosen.name, at: Date.now(), list: result.list, ticks: {} })
  }

  async function raise() {
    if (!file || !saved) return
    setRaising(true)
    setError(null)

    const result = await raiseReceivingAlerts(file, tx("fr", "en") as "fr" | "en")

    setRaising(false)

    if (!result.ok) {
      setError(result.message)
      return
    }

    update({ ...saved, raised: result.fired })
  }

  const upload = (
    <>
      <input
        ref={input}
        type="file"
        accept=".csv,text/csv"
        className="sr-only"
        data-testid="receiving-file"
        aria-label={tx("Choisir le fichier de réception (CSV)", "Choose the receiving file (CSV)")}
        onChange={(e) => {
          void onFile(e.target.files?.[0])
          e.target.value = ""
        }}
      />
    </>
  )

  if (!ready) return null

  if (!saved) {
    return (
      <div className="mx-auto max-w-2xl" data-testid="receiving-empty">
        {upload}
        <ScanDesk busy={busy} onReady={(scanned) => void onFile(scanned)} onPhone={setPhoneOn} />
        <div className={cn(phoneOn && "hidden", "rounded-[28px] border border-dashed border-border bg-card p-8 text-center")}>
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <ClipboardCheck className="h-6 w-6" aria-hidden="true" />
          </span>
          <h3 className="mt-4 font-heading text-xl font-bold">{tx("Vérifiez une réception en quelques minutes", "Check a delivery in minutes")}</h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
            {tx(
              "Envoyez le fichier de votre logiciel de stock. SentrIA ne garde que les lignes à regarder : lot ou date manquants, date ambiguë, deux dates pour un lot, produit déjà périmé.",
              "Send the file from your stock system. SentrIA keeps only the rows to look at: a missing lot or date, an unclear date, two dates for one lot, a product already expired."
            )}
          </p>
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={busy}
            className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-brand px-6 text-sm font-bold text-brand-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            {busy ? tx("Lecture du fichier…", "Reading the file…") : tx("Choisir un fichier CSV", "Choose a CSV file")}
          </button>
          <p className="mt-4 text-xs leading-5 text-muted-foreground">
            {tx(
              "Colonnes lues : produit, lot, date de péremption, quantité, prix d'achat. Il faut au moins le produit et un lot ou une date. Le fichier est lu puis oublié.",
              "Columns read: product, lot, expiry date, quantity, purchase price. At least the product and a lot or a date. The file is read, then forgotten."
            )}
          </p>
          {error && (
            <p role="alert" data-testid="receiving-error" className="mt-4 rounded-xl bg-[var(--tag-critical-bg)] px-4 py-3 text-sm font-medium text-[var(--tag-critical-fg)]">
              {error}
            </p>
          )}
        </div>
      </div>
    )
  }

  return (
    <div data-testid="receiving">
      {upload}
      <ReceivingPage saved={saved} mode={mode} busy={busy} canRaise={!!file} raising={raising} error={error} onMode={pick} onTick={tick} onUntick={untick} onRaise={() => void raise()} onReplace={() => input.current?.click()} onNew={() => update(null)} />
    </div>
  )
}
