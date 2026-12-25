"use client"

import { useEffect, useRef, useState } from "react"

import { Plus } from "@/lib/icons"
import { activityLabel } from "@/lib/activities"
import { useTx } from "@/lib/i18n"
import { placeKey } from "@/lib/order-sources"
import { cn } from "@/lib/utils"
import { fetchFinds, type Finds } from "@/lib/wholesaler-finds"
import { MAX_WHOLESALERS, defaultWholesalerDepartment, moveItem, newWholesaler, readWholesalers, wholesalerDepartments, writeWholesalers, type Wholesaler } from "@/lib/wholesalers"
import { BIG, CHIP, LIME } from "./cart-parts"
import { RING } from "./order-row"
import { WholesalerCard } from "./wholesaler-card"

/** The only department with an order list, so the only one where something was found. */
const ORDERS = "pharmacie"

/** The wholesalers a pharmacy orders from: a name and a website. SentrIA opens the site, and never asks for its password. */
/** `onDepartment` tells the page which department's list is on screen. */
export function WholesalerLinksView({ onDepartment }: { onDepartment?: (department: string) => void }) {
  const tx = useTx()
  const [department, setDepartment] = useState<string | null>(null)
  const [departments, setDepartments] = useState<string[]>([])
  const [list, setList] = useState<Wholesaler[]>([])
  const [removed, setRemoved] = useState<{ w: Wholesaler; at: number } | null>(null)
  const added = useRef<string | null>(null)
  const [finds, setFinds] = useState<Finds | null>(null)

  // The list is in the browser: read after the first render, so the server and the browser draw the same page.
  useEffect(() => {
    const first = defaultWholesalerDepartment()
    setDepartments(wholesalerDepartments())
    setDepartment(first)
    setList(readWholesalers(first))
  }, [])
  useEffect(() => { if (department) onDepartment?.(department) }, [department, onDepartment])
  useEffect(() => {
    if (department !== ORDERS) return
    let on = true
    void fetchFinds().then((read) => { if (on) setFinds(read) })
    return () => { on = false }
  }, [department])

  const commit = (next: Wholesaler[]) => {
    setList(next)
    if (department) writeWholesalers(department, next)
  }
  const add = () => {
    const w = newWholesaler()
    added.current = w.id
    setRemoved(null)
    commit([...list, w])
  }

  const rank = (at: number) => {
    if (list.length < 2) return ""
    const before = list[at - 1]?.name.trim()
    return `(${at + 1}) ${at === 0 ? tx("en premier", "first") : before ? tx(`après ${before}`, `after ${before}`) : tx("ensuite", "next")}`
  }
  const wide = ["", "max-w-[30rem]", "@2xl:grid-cols-2"][list.length] ?? "@2xl:grid-cols-2 @5xl:grid-cols-3"

  return (
    <section data-testid="wholesalers-card" className="@container text-card-foreground">
      <div className="mb-8 flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="max-w-[62ch] text-[15px] leading-6">
          {list.length === 0 && <h2 className={cn(BIG, "-ml-0.5 mb-4 text-[52px] leading-none sm:text-[64px]")}>{tx("Où vous commandez", "Where you order")}</h2>}
          {list.length > 1 && (
            <p data-testid="wholesaler-order" className="font-semibold">
              {tx("SentrIA commence par le premier. Un produit qu'il n'a pas passe au suivant.", "SentrIA starts with the first. A product it does not have goes to the next.")}
            </p>
          )}
          <p>{tx("Dans À commander, un bouton ouvre leur site. SentrIA ne demande jamais votre mot de passe.", "In What to order, one button opens their site. SentrIA never asks for your password.")}</p>
        </div>
        {list.length < MAX_WHOLESALERS && (
          <button type="button" data-testid="wholesaler-add" onClick={add} className={cn(CHIP, "px-4 text-[15px]", list.length === 0 && LIME)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {tx("Ajouter un grossiste", "Add a wholesaler")}
          </button>
        )}
      </div>

      {departments.length > 1 && (
        <div role="group" aria-label={tx("Département", "Department")} data-testid="wholesaler-departments" className="mb-8 flex flex-wrap gap-1.5">
          {departments.map((id) => (
            <button key={id} type="button" data-testid="wholesaler-department" aria-pressed={id === department} onClick={() => { setDepartment(id); setList(readWholesalers(id)); setRemoved(null) }} className={cn(CHIP, "px-4", id === department && LIME)}>
              {activityLabel("health", id, tx) ?? id}
            </button>
          ))}
        </div>
      )}

      {removed && (
        <p role="status" className="mb-6 text-[15px]">
          {tx(`${removed.w.name || "Grossiste"} retiré.`, `${removed.w.name || "Wholesaler"} removed.`)}{" "}
          <button type="button" data-testid="wholesaler-undo" onClick={() => { commit([...list.slice(0, removed.at), removed.w, ...list.slice(removed.at)]); setRemoved(null) }} className={`min-h-11 px-2 font-bold underline underline-offset-4 ${RING}`}>{tx("Annuler", "Undo")}</button>
        </p>
      )}

      {/* Each wholesaler draws the line on its left; the first of a row falls outside and is cut off. */}
      {list.length > 0 && (
        <div className="overflow-hidden">
          <ul className={cn("-ml-[25px] grid gap-x-6 gap-y-14 pb-1 pr-1", wide)}>
            {list.map((w, i) => (
              <WholesalerCard
                key={w.id}
                w={w}
                rank={rank(i)}
                orders={department === ORDERS}
                finds={department === ORDERS && finds ? (finds[placeKey(w.name)] ?? { found: 0, items: [] }) : null}
                onUp={i > 0 ? () => commit(moveItem(list, i, i - 1)) : undefined}
                nameRef={(el) => {
                  if (el && added.current === w.id) { added.current = null; el.focus() }
                }}
                onChange={(next) => commit(list.map((x) => (x.id === w.id ? next : x)))}
                onRemove={() => { setRemoved({ w, at: i }); commit(list.filter((x) => x.id !== w.id)) }}
              />
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
