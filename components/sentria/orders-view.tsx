"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { SITES_CHANGED_EVENT } from "@/lib/active-site"
import { useTx } from "@/lib/i18n"
import { type Basket, boxes, dayName, fetchOrders, markOrdered, moveLine, readyOn, type OrderCheck, type OrderLine, type OrderReady } from "@/lib/order-check"
import { exampleCheck, exampleMark, isTestLink, type Example } from "@/lib/order-example"
import { useIsEmployee } from "@/lib/role"
import { cn } from "@/lib/utils"
import { ExampleBar } from "./example-bar"
import { LearningDial, LearningGround } from "./learning-dial"
import { OrderBasket } from "./order-basket"
import { Cells, GRID, OrderRow, RING } from "./order-row"
import type { ViewKey } from "./types"

const BUTTON = `inline-flex min-h-12 items-center justify-center rounded-full bg-brand px-6 text-[15px] font-bold text-brand-foreground transition-opacity hover:opacity-90 ${RING}`
const PILL = "justify-self-end whitespace-nowrap rounded-full px-3.5 py-1.5 text-[15px] font-bold tabular-nums"
function Head() {
  const tx = useTx()
  return (
    <div aria-hidden="true" className={cn(GRID, "hidden border-b-2 border-brand pb-2.5 pl-12 pr-3 text-sm text-muted-foreground md:grid md:grid-cols-[minmax(0,1fr)_2.75rem_7.75rem_6.5rem_4rem]")}>
      <span>{tx("Produit", "Medicine")}</span>
      <span>{tx("Reste", "Left")}</span>
      <span>{tx("Se vend", "Sells")}</span>
      <span>{tx("Tient encore", "Will last")}</span>
      <span className="text-center">{tx("Boîtes", "Boxes")}</span>
    </div>
  )
}

function Ready({ check, onChange, onAddSite, mark }: { mark: typeof markOrdered; onAddSite: () => void; check: OrderReady; onChange: (next: OrderReady) => void }) {
  const tx = useTx()
  const [out, setOut] = useState<string[]>([])
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(false)
  const basket = useMemo(
    () => check.order.filter((l) => !out.includes(l.product)).map((l) => ({ product: l.product, qty: Number(typed[l.product] ?? l.order) })).filter((l) => l.qty > 0),
    [check.order, out, typed]
  )

  const save = async (items: Basket) => {
    setBusy(true)
    setProblem(false)
    const saved = await mark(items)
    setBusy(false)
    if (!saved) return setProblem(true)
    const all = [...check.order, ...check.on_way]
    onChange(
      saved.reduce((now, one) => {
        const line = all.find((l) => l.product === one.product)
        return line ? moveLine(now, line, one.ordered > 0 ? one : null) : now
      }, check)
    )
  }
  const more = check.enough_count - check.enough.length

  return (
    <div className="grid gap-x-6 gap-y-8 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0">
        {problem && <p role="alert" className="mb-4 rounded-2xl bg-[var(--tag-critical-bg)] px-4 py-3 text-sm font-medium text-[var(--tag-critical-fg)]">{tx("Ce n'est pas enregistré. Réessayez.", "This is not saved. Try again.")}</p>}

        {check.order.length === 0 ? (
          <p data-testid="order-none" className="rounded-3xl bg-muted px-5 py-6 text-[15px]">
            {tx("Rien à commander aujourd'hui, parmi les produits que SentrIA connaît.", "Nothing to order today, among the products SentrIA knows.")}
          </p>
        ) : (
          <>
            <Head />
            <ul data-testid="order-list">
              {check.order.map((line) => (
                <OrderRow
                  key={line.product}
                  line={line}
                  cover={check.cover_days}
                  on={!out.includes(line.product)}
                  qty={typed[line.product] ?? String(line.order)}
                  onToggle={() => setOut((now) => (now.includes(line.product) ? now.filter((p) => p !== line.product) : [...now, line.product]))}
                  onQty={(qty) => setTyped((now) => ({ ...now, [line.product]: qty }))}
                />
              ))}
            </ul>
            {check.order_count > check.order.length && (
              <p className="px-3 pt-3 text-sm text-muted-foreground">{tx(`Les ${check.order.length} plus urgents sur ${check.order_count}.`, `The ${check.order.length} most urgent of ${check.order_count}.`)}</p>
            )}
          </>
        )}
      </div>

      {check.order.length > 0 && (
        <aside className="xl:row-span-2">
          <div className="sticky top-0"><OrderBasket basket={basket} busy={busy} onAddSite={onAddSite} onOrdered={check.can_mark ? () => void save(basket) : undefined} /></div>
        </aside>
      )}

      <div className="min-w-0 space-y-8 empty:hidden">
        {check.on_way.length > 0 && (
          <section data-testid="order-onway" >
            <h3 className="font-heading text-xl font-semibold">{tx("Déjà commandés", "Already ordered")}</h3>
            <ul className="mt-2">
              {check.on_way.map((line) => (
                <li key={line.product} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border px-3 py-2.5">
                  <span className="min-w-0 break-words text-[15px] font-semibold">{line.product}</span>
                  <span className="flex items-center gap-3 text-[15px] tabular-nums">
                    {tx(`${boxes(line.ordered, tx)}, le ${dayName(line.ordered_on, tx)}`, `${boxes(line.ordered, tx)}, ${dayName(line.ordered_on, tx)}`)}
                    <button type="button" disabled={busy} onClick={() => void save([{ product: line.product, qty: 0 }])} aria-label={tx(`Annuler ${line.product}`, `Undo ${line.product}`)} className={`min-h-11 rounded-full px-3 text-sm font-bold underline underline-offset-4 hover:bg-muted disabled:opacity-50 ${RING}`}>
                      {tx("Annuler", "Undo")}
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {check.enough.length > 0 && (
          <section data-testid="order-enough" >
            <h3 className="font-heading text-xl font-semibold">{tx("N'en commandez pas : vous en avez assez", "Skip these: you have enough")}</h3>
            <ul className="mt-2">
              {check.enough.map((line) => (
                <li key={line.product} className={cn(GRID, "border-b border-border px-3 py-3")}>
                  <Cells line={line} />
                  <span className={cn(PILL, "bg-muted")}>{boxes(0, tx)}</span>
                </li>
              ))}
            </ul>
            {more > 0 && <p className="px-3 pt-3 text-sm text-muted-foreground">{tx(`Et ${more} autres.`, `And ${more} more.`)}</p>}
          </section>
        )}

        {check.fix_count > 0 && (
          <section data-testid="order-fix" >
            <h3 className="font-heading text-xl font-semibold">{tx("Corrigez d'abord le stock", "Fix the stock first")}</h3>
            <p className="mt-1 max-w-[62ch] text-[15px] leading-6">
              {tx("Votre logiciel dit moins que zéro. SentrIA ne peut pas dire combien commander : ", "Your software says less than zero. SentrIA cannot say how many to order: ")}
              <span className="font-semibold">{check.fix.join(", ")}</span>
              {check.fix_count > check.fix.length && tx(` et ${check.fix_count - check.fix.length} autres`, ` and ${check.fix_count - check.fix.length} more`)}.
            </p>
          </section>
        )}

        {(check.stopped_count ?? 0) > 0 && (
          <section data-testid="order-stopped">
            <h3 className="font-heading text-xl font-semibold">{tx("Pas vendus cette semaine", "Not sold this week")}</h3>
            <p className="mt-1 max-w-[62ch] text-[15px] leading-6">
              {tx("Ils se vendaient avant. N'en commandez pas pour l'instant : ", "They sold before. Do not order more for now: ")}
              <span className="font-semibold">{check.stopped?.join(", ")}</span>
              {(check.stopped_count ?? 0) > (check.stopped?.length ?? 0) && tx(` et ${check.stopped_count! - check.stopped!.length} autres`, ` and ${check.stopped_count! - check.stopped!.length} more`)}.
            </p>
          </section>
        )}

        {check.learning_count > 0 && (
          <p data-testid="order-learning-count" className="max-w-[62ch] text-sm leading-6 text-muted-foreground">
            {tx(
              `Pas de chiffre pour ${check.learning_count} produits : ils se vendent rarement, ou SentrIA les apprend encore. Décidez vous-même.`,
              `No number for ${check.learning_count} products: they sell rarely, or SentrIA is still learning them. You decide.`
            )}
          </p>
        )}
      </div>
    </div>
  )
}

type Props = { onNavigate: (view: ViewKey) => void }

export function OrdersView({ onNavigate }: Props) {
  const tx = useTx()
  const [example, setExample] = useState<Example | null>(null)
  const [test, setTest] = useState(false)
  // Read after the first render: the server does not know the address.
  useEffect(() => setTest(isTestLink(window.location.hostname)), [])
  if (!test) return <OrderPage onNavigate={onNavigate} />
  return (
    <>
      <ExampleBar shown={example} onPick={setExample} />
      <OrderPage key={`${example}-${tx("fr", "en")}`} example={example} onNavigate={onNavigate} />
    </>
  )
}

function OrderPage({ onNavigate, example = null }: Props & { example?: Example | null }) {
  const tx = useTx()
  const employee = useIsEmployee()
  const [check, setCheck] = useState<OrderCheck | "failed" | null>(() => (example ? exampleCheck(example, tx) : null))
  const latest = useRef(0)

  const load = useCallback(async () => {
    const mine = ++latest.current
    setCheck(null)
    const answer = await fetchOrders()
    // A slower answer for the site shown before must not replace this one.
    if (mine === latest.current) setCheck(answer)
  }, [])

  useEffect(() => {
    if (example) return
    void load()
    const reread = () => void load()
    window.addEventListener(SITES_CHANGED_EVENT, reread)
    return () => window.removeEventListener(SITES_CHANGED_EVENT, reread)
  }, [load, example])

  const say = (title: string, text: string, action?: React.ReactNode, id?: string) => (
    <div data-testid={id} className="max-w-[62ch]">
      <h2 className="font-heading text-2xl font-semibold leading-tight">{title}</h2>
      <p className="mt-2 text-[15px] leading-6">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )

  let body: React.ReactNode
  if (check === null) {
    body = <p role="status" className="text-[15px] text-muted-foreground">{tx("SentrIA lit vos listes…", "SentrIA is reading your lists…")}</p>
  } else if (check === "failed") {
    body = say(
      tx("La liste n'a pas pu être chargée", "The list could not be loaded"),
      tx("Vérifiez votre connexion, puis réessayez.", "Check your connection, then try again."),
      <button type="button" className={BUTTON} onClick={() => void load()}>{tx("Réessayer", "Try again")}</button>,
      "order-failed"
    )
  } else if (check.state === "no_list") {
    body = say(
      tx("Pas encore de liste de stock", "No stock list yet"),
      tx("SentrIA lit la liste de stock de votre logiciel pour savoir ce qui se vend.", "SentrIA reads the stock list of your software to know what sells."),
      !employee && <button type="button" className={BUTTON} onClick={() => onNavigate("sites")}>{tx("Connecter mon logiciel", "Connect my software")}</button>,
      "order-nolist"
    )
  } else if (check.state === "learning") {
    // The whole panel is the dial: there is nothing to do here but wait.
    return (
      <section data-testid="orders" className="squircle relative isolate flex min-h-[calc(100%-4.75rem)] flex-col justify-center overflow-hidden rounded-[32px] bg-[#0b0c08] px-5 py-8 text-center text-white sm:px-8">
        <LearningGround />
        <div data-testid="order-learning" className="relative">
          <LearningDial days={check.learned_days} of={check.learn_days} />
          <h2 className="mx-auto mt-6 max-w-[24ch] text-balance font-heading text-2xl font-semibold leading-tight sm:text-[28px]">{tx("SentrIA apprend ce qui se vend vite", "SentrIA is learning what sells fast")}</h2>
          <p className="mx-auto mt-2 max-w-[52ch] text-pretty text-[15px] leading-6 text-white/80">
            {tx(
              `Commandez comme d'habitude dans votre logiciel. Avec une liste chaque jour, les premiers chiffres arrivent vers le ${readyOn(check, tx)}.`,
              `Order in your software as usual. With one list each day, the first numbers come around ${readyOn(check, tx)}.`
            )}
          </p>
        </div>
      </section>
    )
  } else if (check.state === "stale") {
    body = say(
      tx("Votre liste de stock est trop ancienne", "Your stock list is too old"),
      tx(`Elle date du ${dayName(check.list_date ?? "", tx)}. Un chiffre de commande serait faux.`, `It is from ${dayName(check.list_date ?? "", tx)}. An order number would be wrong.`),
      <button type="button" className={BUTTON} onClick={() => onNavigate("dashboard")}>{tx("Prendre une nouvelle liste", "Get a new list")}</button>,
      "order-stale"
    )
  } else {
    body = (
      <>
        <p className="mb-6 text-[15px] leading-6">
          {tx(
            "Comparez avec la commande de votre logiciel avant de l'envoyer. SentrIA n'envoie pas de commande.",
            "Compare with the order in your software before you send it. SentrIA does not send orders."
          )}{" "}
          <span className="text-muted-foreground">{tx(`Liste du ${dayName(check.list_date ?? "", tx)}.`, `List from ${dayName(check.list_date ?? "", tx)}.`)}</span>
        </p>
        <Ready mark={example ? exampleMark : markOrdered} check={check} onChange={setCheck} onAddSite={() => onNavigate("wholesalers")} />
      </>
    )
  }

  return (
    <section data-testid="orders" className="squircle rounded-[32px] border border-border bg-card p-5 text-card-foreground sm:p-7">
      {body}
    </section>
  )
}
