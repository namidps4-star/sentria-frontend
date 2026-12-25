"use client"

import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"

import { makeBeep, startCamera, shrinkPhoto, takePhoto, type BoxCamera, type CameraProblem, type Seen } from "@/lib/box-camera"
import { makeWatch } from "@/lib/box-watch"
import { cleanCode, shortDate, type Box } from "@/lib/gs1"
import { AlertTriangle, Check, Flashlight, Loader2, Smartphone, Trash2 } from "@/lib/icons"
import { finishScan, joinScan, mergeLines, nameOf, newKey, productOf, readBoxPhoto, readPhone, sendLines, writePhone, type PhoneLine } from "@/lib/scan"
import { cn } from "@/lib/utils"
import { BoxSheet, naming, type Saved, type Sheet } from "./scan-box-sheet"
import { PhotoButton, type PhotoState } from "./scan-photo"

/* The phone's page for a delivery (PH-SCAN). Point at a box, say how many, next box. The computer shows the same list as
 * it grows. No account here: the key in the address opens this one scan. The list is kept on the phone too, so a refresh
 * or a dead network loses nothing. */

type Stage = "loading" | "start" | "scanning" | "done" | "failed"
const SEND_EVERY = 3000

const button = "inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-brand px-6 text-base font-extrabold text-brand-foreground disabled:opacity-50"
const localDay = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10)

export function ScanPage() {
  const [stage, setStage] = useState<Stage>("loading")
  const [why, setWhy] = useState("")
  const [lang, setLang] = useState<"fr" | "en">("fr")
  const [token, setToken] = useState("")
  const [lines, setLines] = useState<PhoneLine[]>([])
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [problem, setProblem] = useState<CameraProblem | null>(null)
  const [starting, setStarting] = useState(false)
  const [hint, setHint] = useState(false)
  const [offline, setOffline] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [light, setLight] = useState<boolean | null>(null)
  const [typed, setTyped] = useState<string | null>(null)
  const [photo, setPhoto] = useState<PhotoState>("idle")
  // The person started typing: the camera gives its room to the keyboard.
  const [byHand, setByHand] = useState(false)

  const video = useRef<HTMLVideoElement>(null)
  const camera = useRef<BoxCamera | null>(null)
  const watch = useRef(makeWatch())
  const beep = useRef<() => void>(() => {})
  const resume = useRef<() => void>(() => {})
  // The list, the open sheet and the key as they are this instant: the camera and the sender run between two renders.
  // Written only by keep, show and join.
  const now = useRef<{ lines: PhoneLine[]; sheet: Sheet | null; token: string }>({ lines: [], sheet: null, token: "" })
  const sending = useRef<Promise<string | null> | null>(null)

  const tx = useCallback((fr: string, en: string) => (lang === "en" ? en : fr), [lang])
  const fail = useCallback((code: string) => {
    camera.current?.stop()
    camera.current = null
    setWhy(code)
    setStage("failed")
  }, [])

  const keep = useCallback((next: PhoneLine[]) => {
    now.current.lines = next
    setLines(next)
    writePhone(now.current.token, next.filter((l) => l.mine))
  }, [])

  const show = useCallback((next: Sheet | null) => {
    now.current.sheet = next
    setSheet(next)
  }, [])

  const join = useCallback(async () => {
    setLang(navigator.language?.toLowerCase().startsWith("en") ? "en" : "fr")
    setStage("loading")
    const key = window.location.hash.slice(1)
    if (!key) return fail("scan_unknown")

    const answer = await joinScan(key)
    if (!answer.ok) return fail(answer.code)

    now.current.token = key
    setToken(key)
    setLang(answer.body.lang)
    keep(mergeLines(readPhone(key), answer.body.lines))
    setStage("start")
  }, [fail, keep])

  useEffect(() => {
    void join()
    // A phone that reads a second square code stays on this page: only the part after # changes.
    const again = () => {
      camera.current?.stop()
      camera.current = null
      show(null)
      void join()
    }
    window.addEventListener("hashchange", again)
    return () => {
      window.removeEventListener("hashchange", again)
      camera.current?.stop()
    }
  }, [join, show])

  /** Sends what is waiting. null when the server has everything, else why not. One at a time. */
  const send = useCallback((): Promise<string | null> => {
    if (sending.current) return sending.current

    const work = async () => {
      if (!now.current.lines.some((l) => (l.mine && !l.sent) || l.naming)) return null
      const answer = await sendLines(now.current.token, now.current.lines)
      setOffline(!answer.ok && answer.code !== "scan_closed" && answer.code !== "scan_expired")
      if (answer.ok) {
        keep(answer.apply(now.current.lines))
        return now.current.lines.some((l) => (l.mine && !l.sent) || l.naming) ? "more" : null
      }
      if (["scan_closed", "scan_expired", "scan_unknown"].includes(answer.code)) fail(answer.code)
      return answer.code
    }

    sending.current = work().finally(() => {
      sending.current = null
    })
    return sending.current
  }, [fail, keep])

  useEffect(() => {
    if (stage !== "scanning" && stage !== "start") return
    const timer = setInterval(() => void send(), SEND_EVERY)
    const back = () => void send()
    window.addEventListener("online", back)
    return () => {
      clearInterval(timer)
      window.removeEventListener("online", back)
    }
  }, [stage, send])

  /** Opens the sheet for a box: at once, the product's name follows. */
  const open = useCallback((box: Box, square: boolean) => {
    const same = now.current.sheet?.code === box.code ? now.current.sheet : null
    const before = same?.product ?? null
    const known = before ?? now.current.lines.find((l) => l.code === box.code && l.product)?.product
    const already = square ? now.current.lines.find((l) => l.mine && l.quantity > 0 && l.code === box.code && l.batch === box.batch && l.expiry === box.expiry)?.quantity ?? 0 : 0
    const next: Sheet = { code: box.code, product: known ?? null, batch: box.batch ?? "", expiry: box.expiry ?? "", square: square && !!(box.batch || box.expiry), already, picked: same?.picked, read: same?.read }

    beep.current()
    show(next)
    if (known != null) return

    void productOf(now.current.token, box.code).then((name) => {
      const s = now.current.sheet
      // No answer (no network): the box is kept by its code and gets its name later.
      if (s?.code === box.code && s.product === null) show({ ...s, product: name === "unknown" ? "" : (name ?? `Code ${box.code}`) })
    })
  }, [show])

  const onSeen = useCallback((seen: Seen[]) => {
    const found = watch.current.look(seen, Date.now())
    const current = now.current.sheet

    if (!found) return
    if (found.kind === "other") {
      if (!current) setHint(true)
      return
    }
    setHint(false)
    if (!current) return open(found.box, found.square)
    // The long barcode opened the sheet, then the square of the same box came into view: it fills the lot and the date.
    if (found.square && !current.square && found.box.code === current.code) open(found.box, true)
  }, [open])

  const start = useCallback(async () => {
    if (!video.current) return
    setStarting(true)
    setProblem(null)
    const result = await startCamera(video.current, onSeen)
    setStarting(false)

    if (typeof result === "string") {
      setProblem(result)
      return
    }
    camera.current?.stop()
    camera.current = result
    setLight(result.light ? false : null)
    setStage("scanning")
  }, [onSeen])

  // Some phones cut the camera when the screen locks or another app opens. It comes back with the page.
  useEffect(() => {
    if (stage !== "scanning") return
    let lock: { release: () => Promise<void> } | null = null
    const stayOn = () => (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen").then((l) => { lock = l }).catch(() => {})
    const back = () => {
      if (document.hidden) return
      void stayOn()
      const track = (video.current?.srcObject as MediaStream | null)?.getVideoTracks()[0]
      if (!track || track.readyState === "ended") void start()
      else void video.current?.play().catch(() => {})
    }
    resume.current = back
    void stayOn()
    document.addEventListener("visibilitychange", back)
    return () => {
      document.removeEventListener("visibilitychange", back)
      void lock?.release().catch(() => {})
    }
  }, [stage, start])

  /** One tap: what the camera shows is read, and fills the open box. */
  const shoot = async (file?: File) => {
    const box = now.current.sheet
    if (!box || !video.current) return
    setPhoto("reading")
    const picture = file ? await shrinkPhoto(file) : await takePhoto(video.current)
    // The camera app can leave ours stopped.
    if (file) resume.current()
    const answer = picture ? await readBoxPhoto(now.current.token, picture) : ({ ok: false, code: "photo_invalid" } as const)
    const current = now.current.sheet

    // The person left this box while it was read.
    if (!current || current.code !== box.code) return setPhoto("idle")
    if (!answer.ok || !picture) return setPhoto({ problem: answer.ok ? "photo_invalid" : answer.code })

    const before = current.read, seen = answer.body
    if (before) URL.revokeObjectURL(before.photo)
    beep.current()
    setPhoto("idle")
    show({
      ...current,
      read: {
        name: seen.name ?? before?.name ?? null, names: seen.names.length ? seen.names : (before?.names ?? []), batch: seen.batch ?? before?.batch ?? null,
        ...(seen.printed ? { expiry: seen.expiry, printed: seen.printed } : { expiry: before?.expiry ?? null, printed: before?.printed ?? null }),
        shots: (before?.shots ?? 0) + 1, photo: URL.createObjectURL(picture),
      },
    })
  }

  const name = (picked: string | null) => {
    const current = now.current.sheet
    if (!current) return
    setPhoto("idle")
    setByHand(false)
    show({ ...current, picked })
  }

  /** The name on the photo was wrong: the camera again. The lot and the date it read stay. */
  const retake = () => {
    const current = now.current.sheet
    if (current?.read) show({ ...current, read: { ...current.read, name: null, names: [] } })
    setPhoto("idle")
    setByHand(false)
  }

  const leave = (code: string) => {
    if (now.current.sheet?.read) URL.revokeObjectURL(now.current.sheet.read.photo)
    setPhoto("idle")
    setByHand(false)
    watch.current.handled(code, Date.now())
    show(null)
  }

  const save = (box: Saved) => {
    if (!sheet) return
    const all = now.current.lines
    const twin = all.find((l) => l.mine && l.quantity > 0 && l.code === sheet.code && l.batch === box.batch && l.expiry === box.expiry)
    const known = box.product && !box.product.startsWith("Code ") ? box.product : null
    const next = twin
      ? all.map((l) => (l === twin ? { ...l, quantity: Math.min(9999, l.quantity + box.quantity), sent: false } : l))
      : [...all, { line_key: newKey(), code: sheet.code, product: known, batch: box.batch, expiry: box.expiry, quantity: box.quantity, sent: false, mine: true }]

    keep(next.map((l) => (known && l.code === sheet.code ? { ...l, product: known, naming: l.naming || (box.named && l.mine) } : l)))
    leave(sheet.code)
    void send()
  }

  const remove = (key: string) => {
    keep(now.current.lines.map((l) => (l.line_key === key ? { ...l, quantity: 0, sent: false } : l)))
    void send()
  }

  const finish = async () => {
    setFinishing(true)
    let left = await send()
    for (let i = 0; left === "more" && i < 10; i += 1) left = await send()
    const done = left ? null : await finishScan(now.current.token)
    setFinishing(false)

    if (done?.ok) {
      camera.current?.stop()
      camera.current = null
      writePhone(now.current.token, null)
      setStage("done")
    } else if (done?.code === "scan_closed" || left === "scan_closed") setStage("done")
    else setOffline(true)
  }

  // The big view stays while there is something to show it: the front of a new box, then its lot and its date.
  const unnamed = !!sheet && naming(sheet)
  const aiming = !!sheet && !byHand && (unnamed ? !sheet.read?.name : !((sheet.batch || sheet.read?.batch) && (sheet.expiry || sheet.read?.expiry)))
  const shown = lines.filter((l) => l.quantity > 0)
  const boxes = shown.reduce((sum, l) => sum + l.quantity, 0)
  const today = localDay()
  const totals = tx(`${shown.length} ${shown.length > 1 ? "lignes" : "ligne"}, ${boxes} ${boxes > 1 ? "boîtes" : "boîte"}`, `${shown.length} ${shown.length === 1 ? "line" : "lines"}, ${boxes} ${boxes === 1 ? "box" : "boxes"}`)

  const message = (icon: React.ReactNode, title: string, body: string, more?: React.ReactNode) => (
    <div className="flex flex-1 flex-col items-center justify-center px-8 py-10 text-center">
      {icon}
      <h1 className="mt-5 font-heading text-2xl font-bold">{title}</h1>
      <p className="mt-2 text-base leading-7 text-muted-foreground">{body}</p>
      {more && <div className="mt-8 w-full">{more}</div>}
    </div>
  )
  const round = (icon: React.ReactNode, brand = false) => <span className={cn("flex h-20 w-20 items-center justify-center rounded-full", brand ? "bg-brand text-brand-foreground" : "bg-muted")}>{icon}</span>

  const failed = () => {
    const words: Record<string, [string, string, string, string]> = {
      scan_closed: ["Ce scan est terminé", "This scan is finished", "Regardez l'ordinateur. Pour continuer, lancez un nouveau scan.", "Look at the computer. To go on, start a new scan."],
      scan_expired: ["Ce scan est trop ancien", "This scan is too old", "Lancez-en un nouveau sur l'ordinateur.", "Start a new one on the computer."],
      scan_unknown: ["Ce code n'ouvre rien", "This code opens nothing", "Sur l'ordinateur, ouvrez Contrôle réception puis visez le code affiché.", "On the computer, open Receiving check, then point at the code shown."],
      rate_limited: ["Trop d'essais", "Too many tries", "Attendez quelques minutes, puis réessayez.", "Wait a few minutes, then try again."],
      network: ["Pas de connexion", "No connection", "Vérifiez le réseau du téléphone, puis réessayez.", "Check the phone's network, then try again."],
    }
    const [frTitle, enTitle, frBody, enBody] = words[why] ?? ["Pas encore disponible", "Not available yet", "Réessayez plus tard.", "Try again later."]
    const retry = !["scan_closed", "scan_expired", "scan_unknown"].includes(why)

    return <div data-testid="scan-failed" data-why={why} className="flex flex-1">{message(round(<AlertTriangle className="h-8 w-8" aria-hidden="true" />), tx(frTitle, enTitle), tx(frBody, enBody), retry && <button type="button" className={button} onClick={() => void join()}>{tx("Réessayer", "Try again")}</button>)}</div>
  }

  const cameraWords: Record<CameraProblem, [string, string]> = {
    denied: ["Le téléphone bloque la caméra pour ce site. Autorisez-la dans les réglages du navigateur, puis réessayez.", "The phone blocks the camera for this site. Allow it in the browser's settings, then try again."],
    none: ["Ce navigateur ne donne pas la caméra. Ouvrez la page dans Safari ou Chrome.", "This browser does not give the camera. Open the page in Safari or Chrome."],
    failed: ["La caméra n'a pas démarré. Fermez les autres applications qui l'utilisent, puis réessayez.", "The camera did not start. Close other apps that use it, then try again."],
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-background text-foreground" data-testid="scan-page" data-stage={stage}>
      {stage === "loading" && <div className="flex flex-1 items-center justify-center" role="status" aria-label={tx("Chargement", "Loading")}><Loader2 className="h-7 w-7 animate-spin text-muted-foreground" aria-hidden="true" /></div>}
      {stage === "failed" && failed()}
      {stage === "done" && <div data-testid="scan-done" className="flex flex-1">{message(round(<Check className="h-9 w-9" aria-hidden="true" />, true), tx("C'est fini", "All done"), tx(`${totals}. La suite est sur l'ordinateur, dans Contrôle réception.`, `${totals}. The rest is on the computer, in Receiving check.`), <>
          {shown.length > 0 && (
            <ul data-testid="scan-done-list" className="mb-6 text-left">
              {[...shown].reverse().map((l) => (
                <li key={l.line_key} data-testid="scan-done-line" className="flex items-center gap-3 border-b border-border py-3">
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-base font-semibold">{nameOf(l)}</p>
                    <p className="text-sm text-muted-foreground">{l.batch ? tx(`Lot ${l.batch}`, `Lot ${l.batch}`) : tx("Sans lot", "No lot")} · {l.expiry ? shortDate(l.expiry) : tx("sans date", "no date")}</p>
                  </div>
                  <strong className="text-lg tabular-nums">{l.quantity}</strong>
                </li>
              ))}
            </ul>
          )}
          <Link href="/" className="flex min-h-12 items-center justify-center text-sm font-semibold underline underline-offset-4">{tx("Ouvrir SentrIA ici", "Open SentrIA here")}</Link>
        </>)}</div>}

      {stage === "start" && message(
        round(<Smartphone className="h-9 w-9" aria-hidden="true" />, true),
        tx("Scannez votre livraison", "Scan your delivery"),
        tx("Visez une boîte par pile. SentrIA lit le code, vous dites combien.", "Point at one box per pile. SentrIA reads the code, you say how many."),
        <div className="grid gap-3">
          {problem && <p role="alert" data-testid="scan-camera-problem" className="rounded-2xl bg-[var(--tag-warning-bg)] px-4 py-3 text-left text-sm font-medium leading-6 text-[var(--tag-warning-fg)]">{tx(...cameraWords[problem])}</p>}
          <button type="button" data-testid="scan-start" className={button} disabled={starting} onClick={() => { beep.current = makeBeep(); void start() }}>
            {starting ? tx("La caméra démarre…", "Starting the camera…") : problem ? tx("Réessayer", "Try again") : tx("Ouvrir la caméra", "Turn on the camera")}
          </button>
          {shown.length > 0 && <p className="text-sm text-muted-foreground">{tx(`Déjà dans la liste : ${totals}.`, `Already in the list: ${totals}.`)}</p>}
        </div>
      )}

      {/* In the page from the start: the camera needs somewhere to go when the button is tapped. */}
      <div className={cn("sticky top-0 z-10 bg-background px-4 pb-3 pt-4", stage !== "scanning" && "hidden")}>
        <div className={cn("relative overflow-hidden rounded-[28px] bg-black transition-[height] duration-200", (sheet && !aiming) || typed !== null ? "h-36" : "h-[44dvh]")}>
          <video ref={video} muted playsInline aria-label={tx("Vue de la caméra", "Camera view")} className="h-full w-full object-cover" />
          {!sheet && <span className="pointer-events-none absolute inset-0 m-auto aspect-square h-[70%] rounded-3xl border-[3px] border-white/90" aria-hidden="true" />}
          {!sheet && typed === null && (
            <p role="status" className="absolute inset-x-3 bottom-3 rounded-full bg-black/70 px-4 py-2 text-center text-sm font-semibold text-white">
              {hint ? tx("Ce n'est pas un code de produit. Essayez un autre côté.", "Not a product code. Try another side.") : tx("Mettez le code dans le cadre", "Put the code in the frame")}
            </p>
          )}
          {aiming && <PhotoButton state={photo} naming={unnamed} onShoot={() => void shoot()} onFile={(file) => void shoot(file)} tx={tx} />}
          {light !== null && (
            <button type="button" data-testid="scan-light" aria-pressed={light} aria-label={tx("Lampe", "Light")} onClick={() => { void camera.current?.light?.(!light); setLight(!light) }} className={cn("absolute right-3 top-3 flex h-12 w-12 items-center justify-center rounded-full", light ? "bg-brand text-brand-foreground" : "bg-black/60 text-white")}>
              <Flashlight className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {stage === "scanning" && (
        <div className="flex flex-1 flex-col px-4 pb-6">
          {offline && <p role="status" data-testid="scan-offline" className="mb-3 rounded-2xl bg-[var(--tag-warning-bg)] px-4 py-3 text-sm font-medium text-[var(--tag-warning-fg)]">{tx("Pas de réseau. Continuez : tout est gardé et partira ensuite.", "No network. Carry on: everything is kept and will be sent later.")}</p>}

          {sheet ? (
            <BoxSheet key={sheet.code} token={token} sheet={sheet} today={today} photo={photo} byHand={byHand} tx={tx} onShoot={() => void shoot()} onRetake={retake} onName={name} onHand={setByHand} onSave={save} onClose={() => leave(sheet.code)} />
          ) : typed !== null ? (
            <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); const code = cleanCode(typed); if (code) { setTyped(null); open({ code, batch: null, expiry: null }, false) } }}>
              <label className="grid gap-1.5 text-sm font-medium">
                {tx("Le numéro sous le code-barres", "The number under the barcode")}
                <input data-testid="scan-code-typed" autoFocus inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value.replace(/\D/g, "").slice(0, 14))} className="h-14 rounded-2xl border border-border bg-background px-4 text-xl font-bold tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
              </label>
              {typed.length >= 13 && !cleanCode(typed) && <p role="alert" className="text-sm font-medium">{tx("Un chiffre est faux. Relisez le numéro.", "One digit is wrong. Read the number again.")}</p>}
              <button type="submit" disabled={!cleanCode(typed)} className={button}>{tx("Continuer", "Go on")}</button>
              <button type="button" onClick={() => setTyped(null)} className="min-h-12 text-sm font-semibold">{tx("Retour à la caméra", "Back to the camera")}</button>
            </form>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <p data-testid="scan-totals" className="text-sm font-bold tabular-nums">{totals}</p>
                <button type="button" data-testid="scan-type-code" onClick={() => setTyped("")} className="min-h-11 text-sm font-semibold underline underline-offset-4">{tx("Code illisible ?", "Can't read a code?")}</button>
              </div>
              <ul className="mb-4 mt-1">
                {[...shown].reverse().map((l) => (
                  <li key={l.line_key} data-testid="scan-line" className="flex items-center gap-3 border-b border-border py-3">
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-base font-semibold">{nameOf(l)}</p>
                      <p className={cn("text-sm text-muted-foreground", l.expiry && l.expiry < today && "font-bold text-[var(--tag-danger-fg)]")}>
                        {l.batch ? tx(`Lot ${l.batch}`, `Lot ${l.batch}`) : tx("Sans lot", "No lot")} · {l.expiry ? shortDate(l.expiry) : tx("sans date", "no date")}
                        {l.expiry && l.expiry < today ? tx(" · périmé", " · expired") : ""}
                        {l.mine && !l.sent ? tx(" · à envoyer", " · to send") : ""}
                      </p>
                    </div>
                    <strong className="text-lg tabular-nums">{l.quantity}</strong>
                    {l.mine && <button type="button" data-testid="scan-remove" aria-label={tx(`Enlever ${nameOf(l)}`, `Remove ${nameOf(l)}`)} onClick={() => remove(l.line_key)} className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground"><Trash2 className="h-5 w-5" aria-hidden="true" /></button>}
                  </li>
                ))}
              </ul>
              {shown.length > 0 && (
                <button type="button" data-testid="scan-finish" disabled={finishing} onClick={() => void finish()} className={cn(button, "mt-auto")}>{finishing ? tx("Envoi…", "Sending…") : tx("J'ai fini la livraison", "The delivery is done")}</button>
              )}
            </>
          )}
        </div>
      )}
    </main>
  )
}
