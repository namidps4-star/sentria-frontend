"use client"

import { useCallback, useEffect, useState } from "react"

import { shortDate } from "@/lib/gs1"
import { useTx } from "@/lib/i18n"
import { Check, Download } from "@/lib/icons"
import { dayName } from "@/lib/order-check"
import { boxCount, closeCount, fetchCount, problemWords, resultCsv, sendHand, todo, writeKept, type Count, type Finished, type ResultLine } from "@/lib/rfid"
import { cn } from "@/lib/utils"
import { ACTION, Alert, BIG, BLACK, CartPage, CHIP, FIELD, FLAT_LINK, Facts, Figure, LIME, LINES, More, PackRow, PackRows, SQUARE, Tag, Total } from "./cart-parts"
import { RING } from "./order-row"
import { ProductSearch } from "./product-search"
import { SoftwareFix } from "./software-fix"

/* What a count found (PH-RFID): only what a person has to do something about. The figures are the API's; SentrIA changes
 * nothing in the pharmacy's software, and the page says so. */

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

  return <input data-testid="hand" value={text} inputMode="decimal" autoComplete="off" placeholder={tx("Main", "By hand")} aria-invalid={bad} aria-label={tx(`${product}, compté à la main`, `${product}, counted by hand`)} onChange={(e) => setText(e.target.value)} onBlur={() => void save()} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} className={cn(FIELD, "w-24 text-center text-base font-semibold placeholder:text-sm placeholder:font-normal", bad && "outline-2 outline-destructive", RING)} />
}

function Row({ line, open, onHand }: { line: ResultLine; open: boolean; onHand: (product: string, quantity: number | null) => Promise<boolean> }) {
  const tx = useTx()
  const plain = (n: number) => String(n).replace(".", tx(",", "."))
  // Counted by the reader alone, most boxes having no label: no gap is claimed.
  const gap = line.state === "by_hand" ? "?" : line.gap === 0 ? null : `${line.gap > 0 ? "+" : "−"}${plain(Math.abs(line.gap))}`
  return (
    <PackRow
      product={line.product}
      data-testid="result-line"
      data-state={line.state}
      figures={<Figure name={tx(`Logiciel ${plain(line.listed)}`, `Software ${plain(line.listed)}`)}>{tx(`Lecteur ${line.found}`, `Reader ${line.found}`)}</Figure>}
      action={
        <>
          {open ? <Hand key={line.hand} product={line.product} value={line.hand} onSave={(q) => onHand(line.product, q)} /> : line.hand !== null && <span className="text-sm">{tx(`À la main : ${plain(line.hand)}`, `By hand: ${plain(line.hand)}`)}</span>}
          <span data-testid="result-gap" className={cn(BIG, "min-w-20 text-right text-[40px] leading-none")}>{gap ?? <Check className="ml-auto h-7 w-7" aria-hidden="true" />}</span>
        </>
      }
    >
      <Tag tone={line.state === "by_hand" ? "black" : "lime"}>{todo(line, tx)}</Tag>
      {line.shelves.length > 0 && <span className="text-sm">{line.shelves.join(", ")}</span>}
      {line.hand !== null && line.state !== "good" && <SoftwareFix product={line.product} counted={line.hand} className="mt-1.5" />}
    </PackRow>
  )
}

/** A product that is not in the lines: a syrup nobody labelled, for example. */
function Other({ onHand }: { onHand: (product: string, quantity: number | null) => Promise<boolean> }) {
  const tx = useTx()
  const [product, setProduct] = useState<string | null>(null)
  const [quantity, setQuantity] = useState("")
  const [bad, setBad] = useState(false)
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
          <label className="grid min-w-0 gap-1.5 text-[15px] font-semibold">{product}<input data-testid="other-quantity" value={quantity} autoFocus inputMode="decimal" autoComplete="off" aria-invalid={bad} placeholder={tx("Boîtes comptées", "Boxes counted")} onChange={(e) => setQuantity(e.target.value)} className={cn(FIELD, "w-48 px-3 text-base font-semibold", bad && "outline-2 outline-destructive", RING)} /></label>
          <button type="submit" data-testid="other-save" className={cn(CHIP, BLACK, "px-5")}>{tx("Enregistrer", "Save")}</button>
          <button type="button" onClick={() => { setProduct(null); setBad(false) }} className={FLAT_LINK}>{tx("Annuler", "Cancel")}</button>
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
  const [shown, setShown] = useState(LINES)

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

  const alert = problem && <Alert id="result-problem">{problemWords(problem, tx)}</Alert>
  if (!count) return alert ? <div className="grid justify-items-start gap-5">{alert}<button type="button" className={cn(CHIP, "px-5")} onClick={() => void load()}>{tx("Réessayer", "Try again")}</button></div> : <p role="status" className="text-[15px] text-muted-foreground">{tx("SentrIA compare les deux listes…", "SentrIA is comparing the two lists…")}</p>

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

  const side = (
    <>
      <Facts
        rows={[
          { name: tx("Boîtes lues", "Boxes read"), value: result.boxes, id: "result-boxes" },
          { name: tx("Justes", "Right"), value: products(result.good), id: "result-good" },
          ...(result.unknown > 0 ? [{ name: tx("Étiquettes sans produit, non comptées", "Labels with no product, not counted"), value: result.unknown, id: "result-unknown" }] : []),
          ...(count.list_date ? [{ name: tx("Votre liste", "Your list"), value: dayName(count.list_date, tx) }] : []),
        ]}
      />
      <div className="@4xl:mt-auto">
        <Total id="result-left" words={[tx(toSee > 1 ? "produits" : "produit", toSee === 1 ? "product" : "products"), tx("à revoir", "to check")]} n={toSee} className="text-[110px]" />
        {!open && <p data-testid="result-done" className="mt-6 flex items-start gap-2 text-[15px] font-semibold leading-6"><Check className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />{tx("Inventaire terminé. Tapez les bons chiffres dans votre logiciel : SentrIA n'y change rien.", "Count finished. Type the right numbers in your software: SentrIA changes nothing there.")}</p>}
        <div className="mt-6 flex gap-1.5">
          {result.lines.length > 0 && <button type="button" data-testid="result-file" onClick={download} aria-label={tx("Télécharger pour Excel", "Download for Excel")} title={tx("Télécharger pour Excel", "Download for Excel")} className={SQUARE}><Download className="h-5 w-5" aria-hidden="true" /></button>}
          {open && (sure
            ? <button type="button" data-testid="result-finish-sure" disabled={busy} onClick={() => void finish()} className={cn(ACTION, LIME, "text-base")}>{tx("Oui, terminer. On ne pourra plus lire.", "Yes, finish. No more reading after this.")}</button>
            : <button type="button" data-testid="result-finish" disabled={busy} onClick={() => setSure(true)} className={cn(ACTION, BLACK)}>{tx("Terminer l'inventaire", "Finish the count")}</button>)}
        </div>
        {open && <button type="button" data-testid="result-back" disabled={busy} onClick={() => onBack({ ...count, read: result.boxes + result.unknown })} className={cn(FLAT_LINK, "mt-2")}>{tx("Continuer à lire", "Go on reading")}</button>}
      </div>
    </>
  )
  const sub = "text-lg leading-snug tracking-tight text-muted-foreground"

  return (
    <div data-testid="result" data-status={count.status}>
      <CartPage title={tx("Inventaire", "Stock count")} side={side} sub={<span data-testid="result-title">{toSee === 0 ? tx("Rien à revoir", "Nothing to check") : tx(`(${toSee}) ${toSee > 1 ? "produits" : "produit"} à revoir`, `(${toSee}) ${toSee === 1 ? "product" : "products"} to check`)}</span>}>
        {alert && <div className="mb-5">{alert}</div>}
        <PackRows data-testid="result-lines">{result.lines.slice(0, shown).map((line) => <Row key={line.product} line={line} open={open} onHand={hand} />)}</PackRows>
        <More id="result-more" left={result.lines.length - shown} onMore={() => setShown(shown + LINES)} />
        {result.lines_count > result.lines.length && <p className="mt-2 text-sm text-muted-foreground">{tx(`Les ${result.lines.length} premiers sur ${result.lines_count}. Lisez les autres rayons pour raccourcir la liste.`, `The first ${result.lines.length} of ${result.lines_count}. Read the other shelves to make the list shorter.`)}</p>}

        {result.dates.length > 0 && (
          <section className="mt-9" data-testid="result-dates">
            <h3 className={sub}>{tx(`(${result.dates_count}) à sortir ou à vendre d'abord`, `(${result.dates_count}) take out or sell first`)}</h3>
            <PackRows>
              {result.dates.slice(0, LINES).map((d) => (
                <PackRow key={`${d.product}|${d.batch}|${d.expiry}`} data-testid="result-date" product={d.product} figures={<Figure name={d.shelves.join(", ") || tx("Sans rayon", "No shelf")}>{boxCount(d.boxes, tx)}</Figure>}>
                  <Tag tone={d.expired ? "red" : "lime"}>{d.expired ? tx(`Périmé ${shortDate(d.expiry!)}, à sortir`, `Expired ${shortDate(d.expiry!)}, take out`) : tx(`${shortDate(d.expiry!)}, à vendre d'abord`, `${shortDate(d.expiry!)}, sell first`)}</Tag>
                </PackRow>
              ))}
            </PackRows>
            {result.dates_count > LINES && <p className="mt-2 text-sm text-muted-foreground">{tx(`Les ${LINES} premières dates sur ${result.dates_count}.`, `The first ${LINES} dates of ${result.dates_count}.`)}</p>}
          </section>
        )}

        {result.no_label.products > 0 && <p data-testid="result-nolabel" className="mt-7 max-w-[66ch] text-sm leading-6 text-muted-foreground">{tx(`${products(result.no_label.products)} de votre liste ${result.no_label.products > 1 ? "n'ont" : "n'a"} pas encore d'étiquette. Le lecteur ne peut pas ${result.no_label.products > 1 ? "les" : "le"} compter.`, `${products(result.no_label.products)} on your list ${result.no_label.products === 1 ? "has" : "have"} no label yet. The reader cannot count ${result.no_label.products === 1 ? "it" : "them"}.`)}</p>}
        {open && <Other onHand={hand} />}
      </CartPage>
    </div>
  )
}
