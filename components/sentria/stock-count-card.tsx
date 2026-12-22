"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { SITES_CHANGED_EVENT } from "@/lib/active-site"
import { useTx, type Tx } from "@/lib/i18n"
import { formatAmount } from "@/lib/locale"
import { fetchCounts, isNumber, readTyped, sendCount, sendFixed, totals, type CountAsk, type CountList, type CountResult } from "@/lib/stock-counts"
import { useCanSeeAmounts } from "@/lib/use-plan"
import { cn } from "@/lib/utils"
import { StatusTag } from "./status-tag"

/* Count these 5 (F-COUNT5), on the pharmacy dashboard. One product at a time: count, type the number, and only then see
 * what the software says. When the two differ the person reads the software again, because some may have been sold. */

type Step =
  | { at: "list" }
  | { at: "count"; product: string }
  | { at: "ask"; product: string; counted: number; ask: CountAsk }
  | { at: "result"; product: string; result: CountResult }
  | { at: "done" }

const RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
const MAIN = `inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand px-6 py-2 text-[15px] font-bold text-brand-foreground transition-opacity hover:opacity-90 disabled:bg-muted disabled:text-muted-foreground ${RING}`
const PLAIN = `inline-flex min-h-11 w-full items-center justify-center rounded-full px-5 text-sm font-bold hover:bg-muted disabled:opacity-50 ${RING}`

function ResultTag({ result, tx }: { result: CountResult | null; tx: Tx }) {
  if (!result) return <StatusTag tone="neutral" icon={false}>{tx("À compter", "To count")}</StatusTag>
  if (result.status === "phantom") return <StatusTag tone="danger" icon={false}>{tx("Stock fantôme", "Phantom stock")}</StatusTag>
  if (result.status === "extra") return <StatusTag tone="info" icon={false}>{tx("En plus", "Extra")}</StatusTag>
  return <StatusTag tone="success" icon={false}>{tx("Bon", "Good")}</StatusTag>
}

function NumberField({ label, value, onChange, mayBeNegative = false, tx }: { label: string; value: string; onChange: (v: string) => void; mayBeNegative?: boolean; tx: Tx }) {
  const step = (by: number) => {
    const next = (isNumber(value) ? Number(value) : 0) + by
    onChange(String(Math.min(mayBeNegative ? next : Math.max(next, 0), 99999)))
  }
  const round = `flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-muted text-3xl leading-none hover:bg-border ${RING}`

  return (
    <div>
      <label htmlFor="stock-count-number" className="block text-[15px] font-bold">{label}</label>
      <div className="mt-4 flex items-center justify-between gap-3">
        <button type="button" className={round} aria-label={tx("Un de moins", "One less")} onClick={() => step(-1)}>−</button>
        <input
          id="stock-count-number"
          data-testid="count-input"
          inputMode={mayBeNegative ? "text" : "numeric"}
          autoComplete="off"
          placeholder="?"
          value={value}
          onChange={(e) => onChange(readTyped(e.target.value, mayBeNegative))}
          className="w-32 min-w-0 rounded-none border-b-[3px] border-foreground bg-transparent pb-1 text-center font-heading text-6xl font-bold tabular-nums placeholder:text-muted-foreground/50 focus-visible:border-ring focus-visible:outline-none"
        />
        <button type="button" className={round} aria-label={tx("Un de plus", "One more")} onClick={() => step(1)}>+</button>
      </div>
    </div>
  )
}

export function StockCountCard() {
  const tx = useTx()
  const amounts = useCanSeeAmounts()
  const [list, setList] = useState<CountList | "none" | "failed" | null>(null)
  const [step, setStep] = useState<Step>({ at: "list" })
  const [typed, setTyped] = useState("")
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const latest = useRef(0)

  const load = useCallback(async () => {
    const mine = ++latest.current
    const answer = await fetchCounts()
    // A slower answer for the site shown before must not replace this one.
    if (mine === latest.current) setList(answer)
  }, [])

  useEffect(() => {
    void load()
    const reread = () => {
      setStep({ at: "list" })
      setProblem(null)
      setList(null)
      void load()
    }
    window.addEventListener(SITES_CHANGED_EVENT, reread)
    return () => window.removeEventListener(SITES_CHANGED_EVENT, reread)
  }, [load])

  if (list === null || list === "none") return null

  const shell = "t-enter squircle rounded-[32px] border border-border bg-card p-5 text-card-foreground sm:p-7"

  if (list === "failed") {
    return (
      <section data-testid="stock-count" className={shell}>
        <p className="text-sm">{tx("La liste des produits à compter n'a pas pu être chargée.", "The list of products to count could not be loaded.")}</p>
        <button type="button" className={cn(PLAIN, "mt-2 w-auto")} onClick={() => void load()}>{tx("Réessayer", "Try again")}</button>
      </section>
    )
  }

  const { items, to_fix: earlier } = list
  // What was left for later today waits with the earlier ones.
  const toFix = [...items.flatMap((i) => (i.result && i.result.status !== "good" && !i.result.fixed ? [i.result] : [])), ...earlier]
  if (!items.length && !toFix.length) return null

  const money = (value: number) => formatAmount(value, "", tx)
  const sums = totals(items)
  const left = items.filter((i) => !i.result)

  const go = (next: Step) => {
    setStep(next)
    setTyped("")
    setProblem(null)
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: false }))
  }

  const failure = (code: string) =>
    setProblem(
      code === "product_unknown"
        ? tx("Ce produit n'est plus sur votre dernière liste. Passez au suivant.", "This product is no longer on your last list. Go to the next one.")
        : tx("Ce n'est pas enregistré. Réessayez.", "This is not saved. Try again.")
    )

  const keep = (result: CountResult) =>
    setList({ ...list, items: items.map((i) => (i.product === result.product ? { ...i, result } : i)), to_fix: earlier.filter((r) => r.id !== result.id) })

  const submit = async (product: string, counted: number, software?: number) => {
    setBusy(true)
    setProblem(null)
    const answer = await sendCount(product, counted, software)
    setBusy(false)
    if (!answer.ok) return failure(answer.code)
    if (answer.body.status === "ask") return go({ at: "ask", product, counted, ask: answer.body })
    keep(answer.body)
    go({ at: "result", product, result: answer.body })
  }

  const next = (after?: string) => {
    const following = left.find((i) => i.product !== after)
    if (following) return go({ at: "count", product: following.product })
    go({ at: "done" })
  }

  const fixed = async (result: CountResult, then?: () => void) => {
    setBusy(true)
    setProblem(null)
    const answer = await sendFixed(result.id)
    setBusy(false)
    if (!answer.ok) return failure(answer.code)
    keep(answer.body)
    then?.()
  }

  const rows = (
    <ul className="divide-y divide-border border-y border-border">
      {items.map((i) => (
        <li key={i.product} data-testid="count-row" className="flex min-h-14 items-center justify-between gap-3 py-2.5">
          <span className="min-w-0 break-words text-[15px] font-bold leading-snug">{i.product}</span>
          <ResultTag result={i.result} tx={tx} />
        </li>
      ))}
    </ul>
  )

  const problemLine = <p role="alert" className="text-sm font-semibold text-destructive empty:hidden">{problem}</p>
  const title = "font-heading text-2xl font-bold leading-tight tracking-tight text-balance outline-none sm:text-[28px]"
  const two = "grid gap-6 lg:grid-cols-2 lg:gap-12"

  if (step.at === "list" || step.at === "done") {
    const done = step.at === "done" || left.length === 0

    return (
      <section data-testid="stock-count" data-step={step.at} className={shell}>
        <div className={two}>
          <div className="flex flex-col gap-3">
            <h3 ref={heading} tabIndex={-1} className={title}>
              {items.length === 0
                ? tx("À taper dans votre logiciel", "To type in your software")
                : done
                  ? tx("Fini pour aujourd'hui", "Done for today")
                  : items.length === 1
                    ? tx("Comptez ce produit aujourd'hui", "Count this product today")
                    : tx(`Comptez ces ${items.length} produits aujourd'hui`, `Count these ${items.length} today`)}
            </h3>
            {items.length > 0 && !done && (
              <p className="max-w-[46ch] text-[15px] leading-6 text-muted-foreground">
                {tx("Environ 5 minutes. SentrIA a choisi des produits sans alerte, en commençant par ceux qui valent le plus.", "About 5 minutes. SentrIA picked products with no alert, starting with those worth the most.")}
              </p>
            )}
            {items.length > 0 && done && (
              <p data-testid="count-summary" className="max-w-[46ch] text-[15px] leading-6">
                <b>{tx(`${sums.good} sur ${sums.done} avec le bon chiffre.`, `${sums.good} of ${sums.done} had the right number.`)}</b>{" "}
                {sums.value > 0 && amounts && tx(`Stock fantôme trouvé : ${money(sums.value)} au prix d'achat.`, `Phantom stock found: ${money(sums.value)} at buy price.`)}{" "}
                {tx("Revenez demain pour d'autres produits.", "Come back tomorrow for other products.")}
              </p>
            )}
            {!done && (
              <button type="button" data-testid="count-start" className={cn(MAIN, "mt-1 lg:mt-auto lg:max-w-xs")} onClick={() => next()}>
                {sums.done ? tx("Continuer à compter", "Go on counting") : tx("Commencer à compter", "Start counting")}
              </button>
            )}
            {problemLine}
          </div>
          <div className="flex flex-col gap-6">
            {items.length > 0 && rows}
            {toFix.length > 0 && (
              <div data-testid="count-to-fix">
                {items.length > 0 && <h4 className="mb-2 text-[15px] font-bold">{tx("À taper dans votre logiciel", "Still to type in your software")}</h4>}
                <ul className="divide-y divide-border border-y border-border">
                  {toFix.map((r) => (
                    <li key={r.id} className="flex min-h-14 items-center justify-between gap-3 py-2">
                      <span className="min-w-0 break-words text-sm leading-5">
                        <b>{r.product}</b><br />{tx(`Tapez ${r.counted}`, `Type ${r.counted}`)}
                      </span>
                      <button type="button" disabled={busy} aria-label={tx(`C'est fait : ${r.product}`, `Done: ${r.product}`)} className={cn(PLAIN, "w-auto shrink-0 border border-border")} onClick={() => void fixed(r)}>
                        {tx("C'est fait", "Done")}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </section>
    )
  }

  const place = items.findIndex((i) => i.product === step.product)
  const negative = step.at === "ask"

  return (
    <section data-testid="stock-count" data-step={step.at} className={shell}>
      <div className={two}>
        <div>
          <p className="text-sm text-muted-foreground">{tx(`Produit ${place + 1} sur ${items.length}`, `Product ${place + 1} of ${items.length}`)}</p>
          <div className="mb-5 mt-3 flex gap-1.5" aria-hidden="true">
            {items.map((i, n) => (
              <span key={i.product} className={cn("h-1.5 flex-1 rounded-full", i.result ? (i.result.status === "good" ? "bg-brand" : "bg-[var(--tag-critical-bg)]") : n === place ? "bg-foreground" : "bg-border")} />
            ))}
          </div>
          <h3 ref={heading} tabIndex={-1} className={cn(title, "break-words")}>{step.product}</h3>
          {step.at === "count" && <p className="mt-3 text-[15px]">{tx("Regardez en rayon et en réserve.", "Look on the shelf and in the back.")}</p>}
          {step.at === "ask" && (
            <div data-testid="count-ask" className="mt-3 space-y-2 text-[15px] leading-6">
              <p className="font-bold">
                {step.ask.same
                  ? tx("Votre dernière liste est ancienne, elle ne suffit pas pour être sûr.", "Your last list is old, so it is not enough to be sure.")
                  : tx(`Votre dernière liste disait ${step.ask.listed}. Vous avez compté ${step.counted}.`, `Your last list said ${step.ask.listed}. You counted ${step.counted}.`)}
              </p>
              <p>{tx("Certains ont peut-être été vendus depuis. Ouvrez votre logiciel et regardez ce produit maintenant.", "Some may have been sold since. Open your software and look at this product now.")}</p>
            </div>
          )}
        </div>

        {step.at !== "result" ? (
          <form
            className="flex flex-col gap-5"
            onSubmit={(e) => {
              e.preventDefault()
              if (!isNumber(typed) || busy) return
              void (step.at === "ask" ? submit(step.product, step.counted, Number(typed)) : submit(step.product, Number(typed)))
            }}
          >
            <NumberField
              label={negative ? tx("Que dit-il maintenant ?", "What does it say now?") : tx("Combien en comptez-vous ?", "How many do you count?")}
              value={typed}
              onChange={setTyped}
              mayBeNegative={negative}
              tx={tx}
            />
            {!negative && (
              <p className="text-sm leading-5 text-muted-foreground">
                {tx("On montre le chiffre de votre logiciel quand vous avez compté. Comme ça, le comptage reste honnête.", "We show your software's number after you count. That keeps the count honest.")}
              </p>
            )}
            {problemLine}
            <div>
              <button type="submit" data-testid="count-submit" className={MAIN} disabled={!isNumber(typed) || busy}>
                {negative ? tx("C'est le chiffre maintenant", "That is the number now") : tx("J'ai fini de compter", "That is my count")}
              </button>
              <button type="button" disabled={busy} className={cn(PLAIN, "mt-1")} onClick={() => go({ at: "list" })}>{tx("Arrêter pour l'instant", "Stop for now")}</button>
            </div>
          </form>
        ) : (
          <div data-testid="count-result" className="flex flex-col gap-4">
            <div><ResultTag result={step.result} tx={tx} /></div>
            <dl className="grid grid-cols-2 divide-x divide-border border-y border-border">
              {[
                [tx("Votre logiciel", "Your software"), step.result.software],
                [tx("Vous avez compté", "You counted"), step.result.counted],
              ].map(([name, n], k) => (
                <div key={name} className={cn("py-3", k === 1 && "pl-5")}>
                  <dt className="text-sm text-muted-foreground">{name}</dt>
                  <dd className="font-heading text-5xl font-bold tabular-nums">{n}</dd>
                </div>
              ))}
            </dl>
            <p className="text-[15px] font-bold">
              {step.result.status === "good" && tx("Bon. Les chiffres sont pareils.", "Good. The numbers match.")}
              {step.result.status === "extra" && tx(`Vous en avez ${step.result.gap} de plus que dans votre logiciel.`, `You have ${step.result.gap} more than your software says.`)}
              {step.result.status === "phantom" &&
                (step.result.value !== null && amounts
                  ? tx(`Il en manque ${step.result.gap}, soit ${money(step.result.value)}.`, `Missing: ${step.result.gap}, worth ${money(step.result.value)}.`)
                  : tx(`Il en manque ${step.result.gap}.`, `Missing: ${step.result.gap}.`))}
            </p>
            {step.result.status !== "good" && (
              <p className="rounded-3xl bg-sidebar px-5 py-4 text-[15px] leading-6 text-sidebar-foreground">
                <b className="block">{tx("À faire maintenant", "Do this now")}</b>
                {tx(`Comptez encore une fois. Même chiffre ? Tapez ${step.result.counted} dans votre logiciel.`, `Count one more time. Same number? Type ${step.result.counted} in your software.`)}
              </p>
            )}
            {problemLine}
            {step.result.status === "good" ? (
              <button type="button" data-testid="count-next" className={MAIN} onClick={() => next(step.product)}>
                {left.length ? tx("Produit suivant", "Next product") : tx("Voir le résultat du jour", "See today's result")}
              </button>
            ) : (
              <div>
                <button type="button" data-testid="count-fixed" disabled={busy} className={MAIN} onClick={() => void fixed(step.result, () => next(step.product))}>
                  {tx("Je l'ai tapé dans mon logiciel", "I typed it in my software")}
                </button>
                <div className="mt-1 grid grid-cols-2 gap-1">
                  <button type="button" data-testid="count-again" disabled={busy} className={PLAIN} onClick={() => go({ at: "count", product: step.product })}>{tx("Autre chiffre", "Another number")}</button>
                  <button type="button" data-testid="count-later" disabled={busy} className={PLAIN} onClick={() => next(step.product)}>{tx("Plus tard", "Later")}</button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
