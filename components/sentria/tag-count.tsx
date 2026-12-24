"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { useTx } from "@/lib/i18n"
import { ArrowRight, Check } from "@/lib/icons"
import { boxCount, nextShelf, nextToSend, problemWords, readKept, sendReads, writeKept, type Count, type Read } from "@/lib/rfid"
import { cn } from "@/lib/utils"
import { MAIN } from "./inventory-view"
import { RING } from "./order-row"
import { LINK, TagReaderBox } from "./tag-reader-box"

/* Counting (PH-RFID): point at a shelf, wait until the number stops, go to the next one. Every label is kept in the browser
 * first and sent after, so a cut connection costs nothing. */

const SEND_EVERY = 700
const RETRY_AFTER = 3000
/** No new label for this long: the shelf is done. */
const STILL = 4000
/** A fast reader gives tens of labels a second: the browser's copy is written this often, and when the page closes. */
const WRITE_EVERY = 300

export function TagCount({ count, onResult }: { count: Count; onResult: () => void }) {
  const tx = useTx()
  const first = tx("Rayon 1", "Shelf 1")
  const [start] = useState(() => readKept(count.id))
  const reads = useRef<Map<string, Read>>(start?.reads ?? new Map())
  const [all, setAll] = useState<Read[]>(() => [...(start?.reads.values() ?? [])])
  const [shelf, setShelf] = useState(start?.shelf ?? first)
  const at = useRef(shelf)
  const [typed, setTyped] = useState<string | null>(null)
  const [onServer, setOnServer] = useState(count.read ?? 0)
  const [problem, setProblem] = useState<string | null>(null)
  const [still, setStill] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const lastNew = useRef(0)

  const writing = useRef<ReturnType<typeof setTimeout> | null>(null)
  const over = useRef(false)

  const write = useCallback(() => {
    if (writing.current) clearTimeout(writing.current)
    writing.current = null
    if (!over.current) writeKept(count.id, { shelf: at.current, reads: reads.current })
  }, [count.id])
  const changed = useCallback(() => {
    setAll([...reads.current.values()])
    writing.current ??= setTimeout(write, WRITE_EVERY)
  }, [write])
  useEffect(() => {
    window.addEventListener("pagehide", write)
    return () => {
      window.removeEventListener("pagehide", write)
      if (writing.current) write()
    }
  }, [write])

  const take = useCallback((tags: string[]) => {
    const fresh = tags.filter((tag) => !reads.current.has(tag))
    if (!fresh.length) return
    for (const tag of fresh) reads.current.set(tag, { shelf: at.current, sent: false })
    lastNew.current = Date.now()
    setStill(false)
    changed()
  }, [changed])

  // One call at a time, for as long as the page is open.
  useEffect(() => {
    let alive = true
    let timer: ReturnType<typeof setTimeout>

    const send = async () => {
      let next = SEND_EVERY
      const batch = nextToSend(reads.current)
      if (batch) {
        const answer = await sendReads(count.id, batch.shelf, batch.tags)
        if (!alive) return
        if (answer.ok) {
          for (const tag of batch.tags) reads.current.set(tag, { shelf: batch.shelf, sent: true, product: answer.body.tags[tag]?.product ?? null })
          changed()
          setOnServer(answer.body.read)
          setProblem(null)
          next = nextToSend(reads.current) ? 0 : SEND_EVERY
        } else {
          setProblem(answer.code)
          if (["count_closed", "count_unknown"].includes(answer.code)) {
            over.current = true
            writeKept(count.id, null)
          }
          if (["count_closed", "count_unknown", "count_full", "plan_required"].includes(answer.code)) return
          next = RETRY_AFTER
        }
      }
      setStill(lastNew.current > 0 && Date.now() - lastNew.current > STILL)
      timer = setTimeout(send, next)
    }

    void send()
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [count.id, changed])

  const waiting = all.filter((r) => !r.sent).length
  const nameless = all.filter((r) => r.product === null).length
  const atShelf = all.filter((r) => r.shelf === shelf).length
  const total = Math.max(all.length, onServer + waiting)
  const newest = all.findLast((r) => r.product)?.product

  // The result is asked for once the server has every label.
  useEffect(() => { if (leaving && !waiting) onResult() }, [leaving, waiting, onResult])

  const rename = () => {
    const name = (typed ?? "").trim()
    // Twenty letters with no space: the reader was still on and typed a label here.
    if (/^\S{20,}$/.test(name)) return setTyped("")
    setTyped(null)
    if (!name) return
    // The labels already read here keep the shelf they were read at.
    at.current = name
    setShelf(name)
    changed()
    setStill(false)
    lastNew.current = 0
  }

  return (
    <div data-testid="counting">
      <p className="max-w-[62ch] text-[15px] leading-6">{tx("Visez le rayon et gardez la gâchette. Bougez lentement le lecteur devant les boîtes.", "Point at the shelf and hold the trigger. Move the reader slowly along the boxes.")}</p>

      <div className="my-6 flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
        <div>
          <p className="flex items-baseline gap-3">
            <strong data-testid="count-total" className="font-heading text-7xl font-bold leading-none tabular-nums sm:text-8xl">{total}</strong>
            <span className="text-lg font-semibold">{tx(total > 1 ? "étiquettes lues" : "étiquette lue", total === 1 ? "label read" : "labels read")}</span>
          </p>
          <p data-testid="count-status" role="status" className="mt-3 flex min-h-6 items-center gap-2 text-[15px]">
            {waiting > 0 && problem
              ? tx(`${waiting} à envoyer dès que la connexion revient.`, `${waiting} to send when the connection is back.`)
              : still
                ? <><Check className="h-4 w-4" aria-hidden="true" />{tx("Le chiffre ne monte plus. Passez au rayon suivant.", "The number has stopped. Go to the next shelf.")}</>
                : newest && tx(`Dernier produit : ${newest}`, `Last product: ${newest}`)}
          </p>
        </div>

        {typed === null ? (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <p data-testid="shelf" className="text-[15px]">
              <strong className="block text-lg">{shelf}</strong>
              {boxCount(atShelf, tx)}
            </p>
            <button type="button" data-testid="shelf-next" onClick={() => setTyped(nextShelf(shelf) === shelf ? "" : nextShelf(shelf))} className={`inline-flex min-h-12 items-center gap-2 rounded-full bg-foreground px-6 text-[15px] font-bold text-background hover:opacity-90 ${RING}`}>
              {tx("Rayon suivant", "Next shelf")}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); rename() }} className="flex w-full flex-wrap items-end gap-3 sm:w-auto">
            <label className="grid gap-1.5 text-sm font-medium">
              {tx("Nom du rayon", "Name of the shelf")}
              <input data-testid="shelf-name" value={typed} maxLength={23} autoFocus autoComplete="off" onChange={(e) => setTyped(e.target.value)} className={`h-12 w-52 rounded-2xl border border-border bg-background px-3 text-base font-semibold ${RING}`} />
            </label>
            <button type="submit" data-testid="shelf-ok" disabled={!typed.trim()} className={MAIN}>{tx("Compter ce rayon", "Count this shelf")}</button>
          </form>
        )}
      </div>

      {typed !== null && <p className="mb-4 text-sm text-muted-foreground">{tx("Relâchez la gâchette. La lecture est en pause.", "Let go of the trigger. Reading is on hold.")}</p>}
      {problem && problem !== "network" && <p role="alert" data-testid="count-problem" className="mb-4 rounded-2xl bg-[var(--tag-critical-bg)] px-4 py-3 text-sm font-medium text-[var(--tag-critical-fg)]">{problemWords(problem, tx)}</p>}
      {nameless > 0 && (
        <p data-testid="count-nameless" className="mb-4 max-w-[62ch] rounded-2xl bg-[var(--tag-watch-bg)] px-4 py-3 text-sm font-medium text-[var(--tag-watch-fg)]">
          {tx(`${nameless} ${nameless > 1 ? "étiquettes ne sont liées" : "étiquette n'est liée"} à aucun produit. C'est souvent le rouleau d'étiquettes neuves : éloignez-le.`, `${nameless} ${nameless > 1 ? "labels have" : "label has"} no product. It is often the roll of new labels: move it away.`)}
        </p>
      )}

      <TagReaderBox on={typed === null && !leaving} onTags={take} />

      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-5">
        <button type="button" data-testid="count-result" disabled={leaving || (!total && !onServer)} onClick={() => setLeaving(true)} className={MAIN}>{tx("Tout est lu, voir le résultat", "All read, see the result")}</button>
        {leaving && (
          <span className="flex flex-wrap items-center gap-x-4 text-[15px]">
            {tx(`Encore ${waiting} à envoyer…`, `Still ${waiting} to send…`)}
            <button type="button" onClick={() => setLeaving(false)} className={cn(LINK)}>{tx("Continuer à lire", "Go on reading")}</button>
          </span>
        )}
      </div>
    </div>
  )
}
