"use client"

import { useCallback, useEffect, useState } from "react"

import { shortDate } from "@/lib/gs1"
import { useTx } from "@/lib/i18n"
import { AlertTriangle, Check, FileDown } from "@/lib/icons"
import { dayName } from "@/lib/order-check"
import { boxCount, closeCount, fetchCount, problemWords, resultCsv, sendHand, todo, writeKept, type Count, type Finished, type ResultLine } from "@/lib/rfid"
import { cn } from "@/lib/utils"
import { MAIN } from "./inventory-view"
import { RING } from "./order-row"
import { ProductSearch } from "./product-search"
import { SoftwareFix } from "./software-fix"
import { LINK } from "./tag-reader-box"

/* What a count found (PH-RFID): only what a person has to do something about. The figures are the API's; SentrIA changes
 * nothing in the pharmacy's software, and the page says so. */

const PAGE = 50
const TONE: Record<ResultLine["state"], string> = {
  less: "bg-[var(--tag-critical-bg)] text-[var(--tag-critical-fg)]",
  more: "bg-[var(--tag-watch-bg)] text-[var(--tag-watch-fg)]",
  by_hand: "bg-muted text-foreground",
  unseen: "bg-[var(--tag-critical-bg)] text-[var(--tag-critical-fg)]",
  good: "bg-[var(--tag-success-bg)] text-[var(--tag-success-fg)]",
}
const GRID = "grid grid-cols-3 items-start md:items-center gap-x-4 gap-y-2 md:grid-cols-[minmax(0,1fr)_5rem_5rem_6.5rem]"

const typedNumber = (text: string) => (/^\d{1,5}([.,]\d{1,2})?$/.test(text.trim()) ? Number(text.trim().replace(",", ".")) : null)

/** The number a person counted. Saved on Enter or when the field is left; emptied, the reader's figure comes back. */
function Hand({ product, value, onSave }: { product: string; value: number | null; onSave: (quantity: number | null) => Promise<boolean> }) {
  const tx = useTx()
  const shown = value === null ? "" : String(value).replace(".", tx(",", "."))
  const [text, setText] = useState(shown)
  const [bad, setBad] = useState(false)
  const save = async () => {
    if (text.trim() === shown) return setBad(false)
    const quantity = typedNumber(text)
    if (text.trim() !== "" && quantity === null) return setBad(true)
    setBad(!(await onSave(quantity)))
  }

  return <input data-testid="hand" value={text} inputMode="decimal" autoComplete="off" aria-invalid={bad} aria-label={tx(`${product}, compté à la main`, `${product}, counted by hand`)} onChange={(e) => setText(e.target.value)} onBlur={() => void save()} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} className={cn(`h-11 w-full rounded-full border bg-background text-center text-base font-bold tabular-nums ${RING}`, bad ? "border-destructive" : "border-border")} />
}

function Row({ line, open, onHand }: { line: ResultLine; open: boolean; onHand: (product: string, quantity: number | null) => Promise<boolean> }) {
  const tx = useTx()
  const num = "text-[15px] tabular-nums md:text-center"
  const cap = "block text-xs text-muted-foreground md:hidden"
  return (
    <li data-testid="result-line" data-state={line.state} className={cn(GRID, "border-b border-border py-3")}>
      <span className="col-span-3 min-w-0 md:col-span-1">
        <strong className="block break-words text-[15px] leading-snug">{line.product}</strong>
        <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className={cn("rounded-md px-2 py-0.5 font-semibold", TONE[line.state])}>
            {line.state !== "by_hand" && line.gap !== 0 && `${line.gap > 0 ? "+" : "−"}${String(Math.abs(line.gap)).replace(".", tx(",", "."))} · `}{todo(line, tx)}
          </span>
          {line.shelves.length > 0 && <span className="text-muted-foreground">{line.shelves.join(", ")}</span>}
        </span>
        {line.hand !== null && line.state !== "good" && <SoftwareFix product={line.product} counted={line.hand} className="mt-3" />}
      </span>
      <span className={num}><span className={cap}>{tx("Logiciel", "Software")}</span>{String(line.listed).replace(".", tx(",", "."))}</span>
      <span className={num}><span className={cap}>{tx("Lecteur", "Reader")}</span>{line.found}</span>
      <span className={num}><span className={cap}>{tx("À la main", "By hand")}</span>{open ? <Hand key={line.hand} product={line.product} value={line.hand} onSave={(q) => onHand(line.product, q)} /> : (line.hand ?? "")}</span>
    </li>
  )
}

/** A product that is not in the lines: a syrup nobody labelled, for example. */
function Other({ onHand }: { onHand: (product: string, quantity: number | null) => Promise<boolean> }) {
  const tx = useTx()
  const [product, setProduct] = useState<string | null>(null)
  const [quantity, setQuantity] = useState("")
  const [bad, setBad] = useState(false)
  const field = `h-12 rounded-2xl border border-border bg-background px-3 text-base font-semibold ${RING}`
  const save = async () => {
    const number = typedNumber(quantity)
    if (product === null || number === null) return setBad(true)
    if (!(await onHand(product, number))) return setBad(true)
    setProduct(null); setQuantity(""); setBad(false)
  }

  return (
    <section className="mt-9 max-w-xl">
      <h3 className="font-heading text-xl font-semibold">{tx("Compter un autre produit à la main", "Count another product by hand")}</h3>
      <p className="mt-1 text-[15px] leading-6">{tx("Pour un sirop, une boîte en métal, une boîte ouverte : tout ce que le lecteur ne voit pas.", "For a syrup, a metal box, an opened box: whatever the reader cannot see.")}</p>
      {product === null ? (
        <ProductSearch id="other" onPick={setProduct} />
      ) : (
        <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void save() }}>
          <label className="grid min-w-0 gap-1.5 text-[15px] font-semibold">{product}<input data-testid="other-quantity" value={quantity} autoFocus inputMode="decimal" autoComplete="off" aria-invalid={bad} placeholder={tx("Boîtes comptées", "Boxes counted")} onChange={(e) => setQuantity(e.target.value)} className={cn(field, "w-48", bad && "border-destructive")} /></label>
          <button type="submit" data-testid="other-save" className={MAIN}>{tx("Enregistrer", "Save")}</button>
          <button type="button" onClick={() => { setProduct(null); setBad(false) }} className={LINK}>{tx("Annuler", "Cancel")}</button>
        </form>
      )}
    </section>
  )
}

export function TagResult({ id, onBack }: { id: string; onBack: (count: Count) => void }) {
  const tx = useTx()
  const [count, setCount] = useState<Finished | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  const [shown, setShown] = useState(PAGE)

  const load = useCallback(async () => {
    const answer = await fetchCount(id)
    setProblem(answer.ok ? null : answer.code)
    if (answer.ok) setCount(answer.body)
    return answer.ok
  }, [id])
  useEffect(() => { void load() }, [load])

  const hand = async (product: string, quantity: number | null) => {
    const answer = await sendHand(id, product, quantity)
    if (!answer.ok) { setProblem(answer.code); return false }
    return load()
  }
  const finish = async () => {
    setBusy(true)
    const answer = await closeCount(id)
    setBusy(false)
    setSure(false)
    if (!answer.ok) return setProblem(answer.code)
    writeKept(id, null)
    setProblem(null)
    setCount(answer.body)
  }

  const alert = problem && <p role="alert" data-testid="result-problem" className="mb-5 rounded-2xl bg-[var(--tag-critical-bg)] px-4 py-3 text-sm font-medium text-[var(--tag-critical-fg)]">{problemWords(problem, tx)}</p>
  if (!count) return alert ? <>{alert}<button type="button" className={MAIN} onClick={() => void load()}>{tx("Réessayer", "Try again")}</button></> : <p role="status" className="text-[15px] text-muted-foreground">{tx("SentrIA compare les deux listes…", "SentrIA is comparing the two lists…")}</p>

  const { result } = count
  const open = count.status === "open"
  const toSee = result.lines_count - result.lines.filter((l) => l.state === "good").length
  const download = () => {
    const url = URL.createObjectURL(new Blob([resultCsv(result, tx)], { type: "text/csv;charset=utf-8" }))
    const a = document.createElement("a")
    a.href = url
    a.download = `${tx("inventaire", "stock-count")}-${count.created_at.slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }
  const products = (n: number) => tx(`${n} ${n > 1 ? "produits" : "produit"}`, `${n} ${n === 1 ? "product" : "products"}`)

  return (
    <div data-testid="result" data-status={count.status}>
      {alert}
      <h2 data-testid="result-title" className="font-heading text-3xl font-semibold leading-tight">
        {toSee === 0 ? tx("Rien à revoir", "Nothing to check") : tx(`${products(toSee)} à revoir`, `${products(toSee)} to check`)}
      </h2>
      <p data-testid="result-sum" className="mt-2 max-w-[66ch] text-[15px] leading-6">
        {tx(`${boxCount(result.boxes, tx)} lues. ${products(result.good)} ${result.good > 1 ? "sont justes" : "est juste"}.`, `${boxCount(result.boxes, tx)} read. ${products(result.good)} ${result.good === 1 ? "is" : "are"} right.`)}{" "}
        {count.list_date && <span className="text-muted-foreground">{tx(`Comparé à la liste du ${dayName(count.list_date, tx)}.`, `Compared with the list from ${dayName(count.list_date, tx)}.`)}</span>}
      </p>

      {result.unknown > 0 && <p data-testid="result-unknown" className="mt-4 max-w-[66ch] rounded-2xl bg-[var(--tag-watch-bg)] px-4 py-3 text-sm font-medium text-[var(--tag-watch-fg)]">{tx(`${result.unknown} ${result.unknown > 1 ? "étiquettes lues ne sont liées" : "étiquette lue n'est liée"} à aucun produit. ${result.unknown > 1 ? "Elles ne sont pas comptées" : "Elle n'est pas comptée"}.`, `${result.unknown} ${result.unknown === 1 ? "label read has" : "labels read have"} no product. ${result.unknown === 1 ? "It is" : "They are"} not counted.`)}</p>}

      {result.lines.length > 0 && (
        <section className="mt-7">
          <div aria-hidden="true" className={cn(GRID, "hidden border-b-2 border-brand pb-2.5 text-sm text-muted-foreground md:grid")}>
            <span>{tx("Produit", "Product")}</span><span className="text-center">{tx("Logiciel", "Software")}</span><span className="text-center">{tx("Lecteur", "Reader")}</span><span className="text-center">{tx("À la main", "By hand")}</span>
          </div>
          <ul data-testid="result-lines">{result.lines.slice(0, shown).map((line) => <Row key={line.product} line={line} open={open} onHand={hand} />)}</ul>
          {result.lines.length > shown && <button type="button" data-testid="result-more" onClick={() => setShown(shown + PAGE)} className={`${LINK} mt-2`}>{tx(`Voir la suite (${result.lines.length - shown})`, `Show more (${result.lines.length - shown})`)}</button>}
          {result.lines_count > result.lines.length && <p className="mt-2 text-sm text-muted-foreground">{tx(`Les ${result.lines.length} premiers sur ${result.lines_count}. Lisez les autres rayons pour raccourcir la liste.`, `The first ${result.lines.length} of ${result.lines_count}. Read the other shelves to make the list shorter.`)}</p>}
        </section>
      )}

      {result.dates.length > 0 && (
        <section className="mt-9" data-testid="result-dates">
          <h3 className="font-heading text-xl font-semibold">{tx("Boîtes à sortir ou à vendre d'abord", "Boxes to take out or sell first")}</h3>
          <ul className="mt-2">
            {result.dates.slice(0, PAGE).map((d) => (
              <li key={`${d.product}|${d.batch}|${d.expiry}`} data-testid="result-date" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border py-2.5 text-[15px]">
                <span className="min-w-0 break-words"><strong>{d.product}</strong>, {boxCount(d.boxes, tx)}{d.shelves.length > 0 && `, ${d.shelves.join(", ")}`}</span>
                <span className={cn("flex items-center gap-1.5 rounded-md px-2 py-0.5 text-sm font-semibold tabular-nums", d.expired ? TONE.less : TONE.more)}>
                  {d.expired && <AlertTriangle className="h-4 w-4" aria-hidden="true" />}
                  {d.expired ? tx(`Périmé ${shortDate(d.expiry!)}, à sortir`, `Expired ${shortDate(d.expiry!)}, take out`) : tx(`${shortDate(d.expiry!)}, à vendre d'abord`, `${shortDate(d.expiry!)}, sell first`)}
                </span>
              </li>
            ))}
          </ul>
          {result.dates_count > PAGE && <p className="mt-2 text-sm text-muted-foreground">{tx(`Les ${PAGE} premières dates sur ${result.dates_count}.`, `The first ${PAGE} dates of ${result.dates_count}.`)}</p>}
        </section>
      )}

      {result.no_label.products > 0 && <p data-testid="result-nolabel" className="mt-7 max-w-[66ch] text-sm leading-6 text-muted-foreground">{tx(`${products(result.no_label.products)} de votre liste ${result.no_label.products > 1 ? "n'ont" : "n'a"} pas encore d'étiquette. Le lecteur ne peut pas ${result.no_label.products > 1 ? "les" : "le"} compter.`, `${products(result.no_label.products)} on your list ${result.no_label.products === 1 ? "has" : "have"} no label yet. The reader cannot count ${result.no_label.products === 1 ? "it" : "them"}.`)}</p>}
      {open && <Other onHand={hand} />}

      <div className="mt-8 border-t border-border pt-5">
        {!open && <p data-testid="result-done" className="mb-4 flex items-start gap-2 text-[15px] font-semibold"><Check className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />{tx("Inventaire terminé. Tapez les bons chiffres dans votre logiciel : SentrIA n'y change rien.", "Count finished. Type the right numbers in your software: SentrIA changes nothing there.")}</p>}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          {open && (sure
            ? <button type="button" data-testid="result-finish-sure" disabled={busy} onClick={() => void finish()} className={MAIN}>{tx("Oui, terminer. On ne pourra plus lire.", "Yes, finish. No more reading after this.")}</button>
            : <button type="button" data-testid="result-finish" disabled={busy} onClick={() => setSure(true)} className={MAIN}>{tx("Terminer l'inventaire", "Finish the count")}</button>)}
          {open && <button type="button" data-testid="result-back" disabled={busy} onClick={() => onBack({ ...count, read: result.boxes + result.unknown })} className={LINK}>{tx("Continuer à lire", "Go on reading")}</button>}
          {result.lines.length > 0 && <button type="button" data-testid="result-file" onClick={download} className={cn(LINK, "inline-flex items-center gap-1.5")}><FileDown className="h-4 w-4" aria-hidden="true" />{tx("Télécharger pour Excel", "Download for Excel")}</button>}
        </div>
      </div>
    </div>
  )
}
