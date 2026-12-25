"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { useTx } from "@/lib/i18n"
import { ArrowRight } from "@/lib/icons"
import { boxCount, nextShelf, nextToSend, problemWords, readKept, sendReads, writeKept, type Count, type Read } from "@/lib/rfid"
import { cn } from "@/lib/utils"
import { ACTION, Alert, BIG, BLACK, CartPage, CHIP, FIELD, FLAT_LINK, Facts, Tag } from "./cart-parts"
import { RING } from "./order-row"
import { TagReaderBox } from "./tag-reader-box"

/* Counting (PH-RFID): point at a shelf, wait until the number stops, go to the next one. Every label is kept in the browser
 * first and sent after, so a cut connection costs nothing. */

const SEND_EVERY = 700
const RETRY_AFTER = 3000
/** No new label for this long: the shelf is done. */
const STILL = 4000
/** A fast reader gives tens of labels a second: the browser's copy is written this often, and when the page closes. */
const WRITE_EVERY = 300
/** The last shelves shown with their boxes. */
const SHELVES = 8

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

  const next = () => setTyped(nextShelf(shelf) === shelf ? "" : nextShelf(shelf))
  // The shelves in the order they were read; the one being read is always there.
  const shelves = new Map<string, number>()
  for (const r of all) shelves.set(r.shelf, (shelves.get(r.shelf) ?? 0) + 1)
  if (!shelves.has(shelf)) shelves.set(shelf, 0)
  const latest = [...shelves].slice(-SHELVES)

  const side = (
    <>
      <div data-testid="shelves"><Facts rows={latest.map(([name, n]) => ({ name, value: boxCount(n, tx) }))} /></div>
      <div className="flex flex-col gap-1.5 @4xl:mt-auto">
        {typed === null ? (
          <button type="button" data-testid="shelf-next" onClick={next} className={cn(ACTION, BLACK)}>
            {tx("Rayon suivant", "Next shelf")}
            <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
          </button>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); rename() }} className="flex flex-col gap-1.5">
            <label className="grid gap-1.5 text-sm font-medium">
              {tx("Nom du rayon", "Name of the shelf")}
              <input data-testid="shelf-name" value={typed} maxLength={23} autoFocus autoComplete="off" onChange={(e) => setTyped(e.target.value)} className={cn(FIELD, "h-14 w-full px-3.5 text-lg font-semibold", RING)} />
            </label>
            <button type="submit" data-testid="shelf-ok" disabled={!typed.trim()} className={cn(ACTION, BLACK)}>{tx("Compter ce rayon", "Count this shelf")}</button>
            <p className="text-sm text-muted-foreground">{tx("Relâchez la gâchette. La lecture est en pause.", "Let go of the trigger. Reading is on hold.")}</p>
          </form>
        )}
        <button type="button" data-testid="count-result" disabled={leaving || (!total && !onServer)} onClick={() => setLeaving(true)} className={cn(ACTION, "bg-muted")}>{tx("Tout est lu, voir le résultat", "All read, see the result")}</button>
        {leaving && (
          <p className="flex flex-wrap items-center gap-x-4 text-[15px]">
            {tx(`Encore ${waiting} à envoyer…`, `Still ${waiting} to send…`)}
            <button type="button" onClick={() => setLeaving(false)} className={FLAT_LINK}>{tx("Continuer à lire", "Go on reading")}</button>
          </p>
        )}
      </div>
    </>
  )

  return (
    <div data-testid="counting">
      <CartPage title={shelf} titleId="shelf" sub={tx("Bougez lentement le lecteur devant les boîtes", "Move the reader slowly along the boxes")} side={side} quick={typed === null && <button type="button" data-testid="shelf-quick" onClick={next} className={cn(CHIP, BLACK, "px-4")}>{tx("Rayon suivant", "Next shelf")}<ArrowRight className="h-4 w-4" aria-hidden="true" /></button>}>
        <div className="@container">
          <strong data-testid="count-total" style={{ fontSize: `min(24rem, 55cqw, ${Math.round(158 / String(total).length)}cqw)` }} className={cn(BIG, "-ml-[0.035em] block leading-[0.86]")}>{total}</strong>
        </div>
        <div className="mt-7 flex min-h-8 flex-wrap items-center gap-x-3 gap-y-2 text-xl tracking-tight">
          <span>{tx(total > 1 ? "étiquettes lues" : "étiquette lue", total === 1 ? "label read" : "labels read")}</span>
          <span data-testid="count-status" role="status" className="text-[15px] tracking-normal">
            {waiting > 0 && problem
              ? <Tag tone="black">{tx(`${waiting} à envoyer dès que la connexion revient.`, `${waiting} to send when the connection is back.`)}</Tag>
              : still
                ? <Tag>{tx("Le chiffre ne monte plus. Passez au rayon suivant.", "The number has stopped. Go to the next shelf.")}</Tag>
                : newest && tx(`Dernier produit : ${newest}`, `Last product: ${newest}`)}
          </span>
        </div>
        <div className="mt-7 grid gap-4">
          {problem && problem !== "network" && <Alert id="count-problem">{problemWords(problem, tx)}</Alert>}
          {nameless > 0 && (
            <p data-testid="count-nameless" className="max-w-[62ch] text-[15px] font-semibold leading-6">
              {tx(`${nameless} ${nameless > 1 ? "étiquettes ne sont liées" : "étiquette n'est liée"} à aucun produit. C'est souvent le rouleau d'étiquettes neuves : éloignez-le.`, `${nameless} ${nameless > 1 ? "labels have" : "label has"} no product. It is often the roll of new labels: move it away.`)}
            </p>
          )}
          <TagReaderBox on={typed === null && !leaving} onTags={take} />
        </div>
      </CartPage>
    </div>
  )
}
