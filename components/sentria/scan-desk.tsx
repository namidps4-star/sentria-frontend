"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { encode } from "uqr"

import { shortDate } from "@/lib/gs1"
import { useTx } from "@/lib/i18n"
import { Check, QrCode, Smartphone } from "@/lib/icons"
import { closeScan, nameOf, openScan, recentScans, scanFile, scanUrl, watchScan, type Recent, type Scan } from "@/lib/scan"

/* The computer's side of a scanned delivery (PH-SCAN): show the square code, watch the list grow, then hand it to the
 * receiving check as if it were a file. On a phone there is no code to show: the button goes straight to the camera. */

const LOOK_EVERY = 2500
const pill = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-brand px-6 text-sm font-bold text-brand-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"

/** Black on white in both themes, with its white edge: phones read it best so. */
function Square({ url, label }: { url: string; label: string }) {
  const { path, size } = useMemo(() => {
    const { data, size } = encode(url, { border: 3 })
    return { size, path: data.map((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : "")).join("")).join("") }
  }, [url])

  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} data-testid="scan-square" shapeRendering="crispEdges" className="h-52 w-52 shrink-0 rounded-3xl bg-white">
      <path d={path} fill="#000" />
    </svg>
  )
}

export function ScanDesk({ busy, onReady, onPhone: tellPhone }: { busy: boolean; onReady: (file: File) => void; onPhone: (on: boolean) => void }) {
  const tx = useTx()
  const [recent, setRecent] = useState<Recent[] | "off" | "plan">("off")
  const [url, setUrl] = useState<string | null>(null)
  const [id, setId] = useState<string | null>(null)
  const [scan, setScan] = useState<Scan | null>(null)
  const [waiting, setWaiting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [onPhone, setOnPhone] = useState(false)

  useEffect(() => {
    let alive = true
    setOnPhone(window.matchMedia("(pointer: coarse) and (max-width: 820px)").matches)
    void recentScans().then((r) => alive && setRecent(r))
    return () => {
      alive = false
    }
  }, [])

  const words = useCallback(
    (code: string) =>
      code === "plan_required" ? tx("Le scan est inclus à partir de l'offre Pro.", "The scan is included from the Pro plan.")
      : code === "scan_limit" ? tx("Trop de scans aujourd'hui.", "Too many scans today.")
      : tx("Ça n'a pas marché. Réessayez dans un instant.", "That did not work. Try again in a moment."),
    [tx]
  )

  const done = useCallback((finished: Scan) => {
    setId(null)
    setUrl(null)
    setScan(null)
    if (finished.lines.length) onReady(scanFile(finished))
  }, [onReady])

  // The list as the phone fills it. When the phone says it is done, the check starts by itself.
  useEffect(() => {
    if (!id) return
    let alive = true
    let timer: ReturnType<typeof setTimeout>

    const look = async () => {
      if (!document.hidden) {
        const answer = await watchScan(id)
        if (!alive) return
        if (answer.ok && (answer.body.status === "closed" || answer.body.status === "expired")) return done(answer.body)
        if (answer.ok) setScan(answer.body)
      }
      timer = setTimeout(look, LOOK_EVERY)
    }

    void look()
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [id, done])

  const active = id !== null
  useEffect(() => {
    tellPhone(active)
    return () => tellPhone(false)
  }, [active, tellPhone])

  if (recent === "off") return null

  const begin = async () => {
    setWaiting(true)
    setError(null)
    const answer = await openScan(tx("fr", "en") as "fr" | "en")
    if (!answer.ok) {
      setWaiting(false)
      return setError(words(answer.code))
    }
    // A full page load on purpose: the camera is allowed by the page the browser loads (next.config.mjs).
    if (onPhone) return window.location.assign(scanUrl(answer.body.token))
    setWaiting(false)
    setUrl(scanUrl(answer.body.token))
    setId(answer.body.id)
  }

  const check = async (which: string) => {
    setWaiting(true)
    setError(null)
    const answer = await closeScan(which)
    setWaiting(false)
    if (answer.ok) done(answer.body)
    else setError(words(answer.code))
  }

  const lines = scan?.lines ?? []
  const boxes = lines.reduce((sum, l) => sum + l.quantity, 0)
  const count = (l: number, b: number) => tx(`${l} ${l > 1 ? "lignes" : "ligne"}, ${b} ${b > 1 ? "boîtes" : "boîte"}`, `${l} ${l === 1 ? "line" : "lines"}, ${b} ${b === 1 ? "box" : "boxes"}`)
  const problem = error && <p role="alert" data-testid="scan-desk-error" className="mt-4 rounded-xl bg-[var(--tag-critical-bg)] px-4 py-3 text-sm font-medium text-[var(--tag-critical-fg)]">{error}</p>
  const card = "mb-4 rounded-[28px] border border-border bg-card p-6 sm:p-8"

  if (id && scan && (scan.status === "scanning" || lines.length > 0)) {
    if (lines.length === 0) {
      return (
        <section className={`${card} flex flex-col items-center py-12 text-center sm:py-14`} data-testid="scan-live">
          <span className="grid h-[104px] w-[104px] place-items-center rounded-full border border-border" aria-hidden="true">
            <span className="grid h-[76px] w-[76px] place-items-center rounded-full bg-brand text-brand-foreground"><Check className="h-8 w-8" /></span>
          </span>
          <h3 className="mt-6 font-heading text-[28px] font-bold leading-tight tracking-tight sm:text-4xl">{tx("Le téléphone est connecté", "The phone is connected")}</h3>
          <p className="mt-2 text-base text-muted-foreground sm:text-lg">{tx("Scannez la première boîte.", "Scan the first box.")}</p>
          <div className="my-6 h-px w-28 bg-border" />
          <p data-testid="scan-live-count" className="text-sm tabular-nums text-muted-foreground"><span className="font-semibold text-foreground">0</span> {tx("boîte scannée", "box scanned")}</p>
          {problem}
        </section>
      )
    }

    return (
      <section className={card} data-testid="scan-live">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-heading text-xl font-bold">{tx("Le téléphone est connecté", "The phone is connected")}</h3>
            <p data-testid="scan-live-count" className="mt-1 text-sm tabular-nums text-muted-foreground">{lines.length ? count(lines.length, boxes) : tx("Scannez la première boîte.", "Scan the first box.")}</p>
          </div>
          {lines.length > 0 && (
            <button type="button" data-testid="scan-check" disabled={waiting || busy} onClick={() => void check(id)} className={pill}>
              <Check className="h-4 w-4" aria-hidden="true" />
              {tx("Fini, vérifier la livraison", "Done, check the delivery")}
            </button>
          )}
        </div>
        {lines.length > 0 && (
          <table className="mt-5 w-full text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr><th className="pb-2 font-medium">{tx("Produit", "Product")}</th><th className="pb-2 font-medium">{tx("Lot", "Lot")}</th><th className="pb-2 font-medium">{tx("Péremption", "Expiry")}</th><th className="pb-2 text-right font-medium">{tx("Boîtes", "Boxes")}</th></tr>
            </thead>
            <tbody>
              {[...lines].reverse().map((l) => (
                <tr key={l.line_key} data-testid="scan-live-line" className="border-t border-border">
                  <td className="py-2.5 pr-3 font-semibold">{nameOf(l)}</td>
                  <td className="py-2.5 pr-3">{l.batch ?? tx("à lire", "to read")}</td>
                  <td className="py-2.5 pr-3 tabular-nums">{l.expiry ? shortDate(l.expiry) : tx("à lire", "to read")}</td>
                  <td className="py-2.5 text-right font-semibold tabular-nums">{l.quantity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {problem}
      </section>
    )
  }

  if (url) {
    return (
      <section className={card} data-testid="scan-pair">
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:gap-8">
          <Square url={url} label={tx("Code à viser avec le téléphone", "Code to point the phone at")} />
          <div className="text-center sm:text-left">
            <h3 className="font-heading text-xl font-bold">{tx("Visez ce code avec le téléphone", "Point the phone at this code")}</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{tx("Ouvrez l'appareil photo, visez, touchez le lien. Rien à installer, pas de mot de passe.", "Open the camera, point, tap the link. Nothing to install, no password.")}</p>
            <button type="button" data-testid="scan-stop" onClick={() => { setUrl(null); setId(null); setScan(null) }} className="mt-4 text-sm font-semibold underline underline-offset-4">{tx("Annuler", "Cancel")}</button>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className={card} data-testid="scan-offer">
      <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
        <div className="flex-1">
          <h3 className="font-heading text-xl font-bold">{tx("Scannez la livraison avec un téléphone", "Scan the delivery with a phone")}</h3>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{tx("Un scan par pile. SentrIA lit le produit, et le lot et la date quand la boîte a un petit code carré.", "One scan per pile. SentrIA reads the product, and the lot and date when the box has a small square code.")}</p>
        </div>
        <button type="button" data-testid="scan-begin" disabled={waiting} onClick={() => void begin()} className={pill}>
          {onPhone ? <Smartphone className="h-4 w-4" aria-hidden="true" /> : <QrCode className="h-4 w-4" aria-hidden="true" />}
          {onPhone ? tx("Scanner avec ce téléphone", "Scan with this phone") : tx("Connecter un téléphone", "Connect a phone")}
        </button>
      </div>
      {Array.isArray(recent) && recent.length > 0 && (
        <ul className="mt-5" data-testid="scan-recent">
          {recent.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 border-t border-border py-3 text-sm">
              <span className="tabular-nums">
                <strong>{new Date(r.created_at).toLocaleString(tx("fr-FR", "en-GB"), { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</strong>
                <span className="text-muted-foreground"> · {count(r.lines, r.boxes)}</span>
              </span>
              <button type="button" data-testid="scan-reopen" disabled={waiting || busy} onClick={() => (r.status === "scanning" ? setId(r.id) : void check(r.id))} className="min-h-11 shrink-0 font-semibold underline underline-offset-4">
                {r.status === "scanning" ? tx("En cours, suivre", "In progress, follow") : tx("Vérifier", "Check")}
              </button>
            </li>
          ))}
        </ul>
      )}
      {problem}
    </section>
  )
}
