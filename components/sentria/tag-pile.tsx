"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { shortDate } from "@/lib/gs1"
import { useTx } from "@/lib/i18n"
import { AlertTriangle, Check, Minus, Plus } from "@/lib/icons"
import { AT_ONCE, boxCount, linkPile, lookTags, problemWords, type Pile, type Seen, type What } from "@/lib/rfid"
import { cn } from "@/lib/utils"
import { MAIN } from "./inventory-view"
import { RING } from "./order-row"
import { LINK, TagReaderBox } from "./tag-reader-box"

/* Reading one pile of boxes that just got their labels (PH-RFID). */

const STEP = `flex h-11 w-11 items-center justify-center rounded-full border border-border disabled:opacity-50 ${RING}`
/** The pile is offered once no new label came for this long: the roll nearby may still be answering. */
const STILL = 1500
const ASK_EVERY = 250
const RETRY_AFTER = 3000

export type Chosen = { name: string; batch: string | null; expiry: string | null; what: What; boxes: number }

const newId = () => {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 15) | 64
  b[8] = (b[8] & 63) | 128
  return Array.from(b, (n) => n.toString(16).padStart(2, "0")).join("").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5")
}

export function ReadPile({ chosen, onCancel, onKept }: { chosen: Chosen; onCancel: () => void; onKept: (pile: Pile) => void }) {
  const tx = useTx()
  const [pileId] = useState(newId)
  const [boxes, setBoxes] = useState(chosen.boxes)
  const [seen, setSeen] = useState<Seen>({})
  const [asked, setAsked] = useState(0)
  const [busy, setBusy] = useState(false)
  const [stillAt, setStillAt] = useState(-1)
  const [problem, setProblem] = useState<string | null>(null)
  const known = useRef<Seen>({})
  const queue = useRef(new Set<string>())

  const take = useCallback((tags: string[]) => {
    for (const tag of tags) if (!(tag in known.current)) queue.current.add(tag)
    setAsked(queue.current.size)
  }, [])

  // Ask the server whether each label already has a product, one call at a time.
  useEffect(() => {
    let alive = true
    let timer: ReturnType<typeof setTimeout>

    const ask = async () => {
      let next = ASK_EVERY
      const some = [...queue.current].slice(0, AT_ONCE)
      if (some.length) {
        const answer = await lookTags(some)
        if (!alive) return
        setProblem(answer.ok ? null : answer.code)
        if (answer.ok) {
          // "Read again" may have emptied the queue meanwhile: those answers are dropped.
          for (const tag of some) if (queue.current.delete(tag)) known.current = { ...known.current, [tag]: answer.body.tags[tag] ?? null }
          setSeen(known.current)
          setAsked(queue.current.size)
        } else next = RETRY_AFTER
      }
      timer = setTimeout(ask, next)
    }

    void ask()
    return () => { alive = false; clearTimeout(timer) }
  }, [])

  const fresh = Object.keys(seen).filter((tag) => !seen[tag])
  const others = Object.values(seen).filter((box) => box !== null)
  const names = [...new Set(others.map((box) => box.product))].slice(0, 3).join(", ")
  const missing = boxes - fresh.length

  const quiet = fresh.length + asked
  useEffect(() => {
    const timer = setTimeout(() => setStillAt(quiet), STILL)
    return () => clearTimeout(timer)
  }, [quiet])

  const again = () => { known.current = {}; queue.current.clear(); setSeen({}); setAsked(0); setStillAt(-1); setProblem(null) }
  const save = async () => {
    setBusy(true)
    setProblem(null)
    const answer = await linkPile(pileId, chosen.what, fresh)
    setBusy(false)
    if (answer.ok) return onKept(answer.body)
    // Another device gave one of them a product meanwhile: it shows as a box next to the pile.
    if (answer.code === "tags_taken") { known.current = { ...known.current, ...(answer.body?.tags as Seen) }; return setSeen(known.current) }
    setProblem(answer.code)
  }

  const ready = missing === 0 && stillAt === quiet && !asked
  return (
    <div data-testid="pile-read">
      <h2 className="break-words font-heading text-2xl font-semibold leading-tight">{chosen.name}</h2>
      <p className="mt-1 text-[15px] text-muted-foreground">{chosen.batch ? `Lot ${chosen.batch}` : tx("Sans lot", "No lot")}{chosen.expiry && ` · ${shortDate(chosen.expiry)}`}</p>
      <ol className="mt-4 max-w-[62ch] list-decimal space-y-1 pl-5 text-[15px] leading-6">
        <li>{tx("Collez une étiquette neuve sur chaque boîte de la pile.", "Stick a new label on each box of the pile.")}</li>
        <li>{tx("Rangez le rouleau loin du lecteur. Il répond aussi.", "Put the roll far from the reader. It answers too.")}</li>
        <li>{tx("Visez la pile avec le lecteur.", "Point the reader at the pile.")}</li>
      </ol>

      <div className="my-6 flex flex-wrap items-end gap-x-10 gap-y-5">
        <p className="flex items-baseline gap-3">
          <strong data-testid="pile-count" className="font-heading text-7xl font-bold leading-none tabular-nums">{fresh.length}</strong>
          <span className="text-lg font-semibold">{tx(`sur ${boxCount(boxes, tx)}`, `of ${boxCount(boxes, tx)}`)}</span>
        </p>
        <div role="group" aria-label={tx("Boîtes dans la pile", "Boxes in the pile")} className="flex items-center gap-2">
          <button type="button" data-testid="pile-less" disabled={busy || boxes <= 1} onClick={() => setBoxes(boxes - 1)} aria-label={tx("Une boîte de moins", "One box less")} className={STEP}><Minus className="h-4 w-4" aria-hidden="true" /></button>
          <button type="button" data-testid="pile-more" disabled={busy || boxes >= AT_ONCE} onClick={() => setBoxes(boxes + 1)} aria-label={tx("Une boîte de plus", "One box more")} className={STEP}><Plus className="h-4 w-4" aria-hidden="true" /></button>
          <span className="text-sm text-muted-foreground">{tx("Corriger le nombre de boîtes", "Correct the number of boxes")}</span>
        </div>
      </div>

      <p data-testid="pile-say" role="status" className={cn("mb-4 flex max-w-[62ch] items-start gap-2 rounded-2xl px-4 py-3 text-[15px] font-medium", ready ? "bg-[var(--tag-success-bg)] text-[var(--tag-success-fg)]" : missing < 0 ? "bg-[var(--tag-watch-bg)] text-[var(--tag-watch-fg)]" : "bg-muted")}>
        {ready ? <Check className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /> : missing < 0 && <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />}
        {ready ? tx("Le compte est bon.", "The count is right.")
          : missing < 0 ? tx(`${-missing} de trop. Le lecteur voit autre chose que la pile : éloignez le rouleau, puis relisez.`, `${-missing} too many. The reader sees more than the pile: move the roll away, then read again.`)
          : fresh.length === 0 ? tx("Aucune étiquette neuve lue pour l'instant.", "No new label read yet.")
          : missing === 0 ? tx("Un instant, on vérifie qu'il n'en vient pas d'autres…", "One moment, checking that no more come…")
          : tx(`Il en manque ${missing}. Gardez la gâchette et tournez autour de la pile.`, `${missing} missing. Hold the trigger and move around the pile.`)}
      </p>
      {others.length > 0 && (
        <p data-testid="pile-others" className="mb-4 max-w-[62ch] text-sm leading-6">
          {tx(`Le lecteur voit aussi ${boxCount(others.length, tx)} à côté, ${others.length > 1 ? "déjà étiquetées" : "déjà étiquetée"} (${names}). Rien ne change pour ${others.length > 1 ? "elles" : "elle"}.`, `The reader also sees ${boxCount(others.length, tx)} next to the pile, already labelled (${names}). Nothing changes there.`)}
        </p>
      )}
      {problem && <p role="alert" data-testid="pile-problem" className="mb-4 rounded-2xl bg-[var(--tag-critical-bg)] px-4 py-3 text-sm font-medium text-[var(--tag-critical-fg)]">{problemWords(problem, tx)}</p>}

      <TagReaderBox on={!busy} onTags={take} />

      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-5">
        <button type="button" data-testid="pile-save" disabled={!ready || busy} onClick={() => void save()} className={MAIN}>{tx("Enregistrer la pile", "Save the pile")}</button>
        {Object.keys(seen).length > 0 && <button type="button" data-testid="pile-again" disabled={busy} onClick={again} className={LINK}>{tx("Relire la pile", "Read the pile again")}</button>}
        <button type="button" data-testid="pile-cancel" disabled={busy} onClick={onCancel} className={LINK}>{tx("Annuler", "Cancel")}</button>
      </div>
    </div>
  )
}
