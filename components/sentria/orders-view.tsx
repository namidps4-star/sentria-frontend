"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { SITES_CHANGED_EVENT } from "@/lib/active-site"
import { useTx } from "@/lib/i18n"
import { dayName, fetchOrders, markOrdered, readyOn, type OrderCheck } from "@/lib/order-check"
import { exampleCheck, exampleMark, examplePlaces, exampleSave, isTestLink, type Example } from "@/lib/order-example"
import { places, saveFacts } from "@/lib/order-sources"
import { useIsEmployee } from "@/lib/role"
import { readWholesalers } from "@/lib/wholesalers"
import { ExampleBar } from "./example-bar"
import { LearningDial, LearningGround } from "./learning-dial"
import { OrderReadyList } from "./order-ready"
import { RING } from "./order-row"
import type { ViewKey } from "./types"

const BUTTON = `inline-flex min-h-12 items-center justify-center rounded-full bg-brand px-6 text-[15px] font-bold text-brand-foreground transition-opacity hover:opacity-90 ${RING}`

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
  const [check, setCheck] = useState<OrderCheck | "failed" | null>(() => (example ? exampleCheck(example, tx, new Date(), example === "mine" ? places(readWholesalers("pharmacie")) : []) : null))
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
    const intro = (
      <p className="mb-6 text-[15px] leading-6">
        {tx(
          "Comparez avec la commande de votre logiciel avant de l'envoyer. SentrIA n'envoie pas de commande.",
          "Compare with the order in your software before you send it. SentrIA does not send orders."
        )}{" "}
        <span className="text-muted-foreground">{tx(`Liste du ${dayName(check.list_date ?? "", tx)}.`, `List from ${dayName(check.list_date ?? "", tx)}.`)}</span>
      </p>
    )
    return <OrderReadyList intro={intro} mark={example ? exampleMark : markOrdered} note={example ? exampleSave : saveFacts} madeUp={example === "order" ? examplePlaces(tx, window.location.origin) : undefined} check={check} onChange={setCheck} onAddSite={() => onNavigate("wholesalers")} />
  }

  return (
    <section data-testid="orders" className="squircle rounded-[32px] border border-border bg-card p-5 text-card-foreground sm:p-7">
      {body}
    </section>
  )
}
