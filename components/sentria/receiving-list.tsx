"use client"

import { useState } from "react"

import { useTx } from "@/lib/i18n"
import { formatAmount } from "@/lib/locale"
import type { Item, Tick as Ticked, Ticks } from "@/lib/receiving"
import { byWorst, hasLot, shortWhy } from "@/lib/receiving-words"
import { useCanSeeAmounts } from "@/lib/use-plan"
import { cn } from "@/lib/utils"
import { CHIP, FIELD, Figure, LINES, More, PackRow, PackRows, Tag, Tick } from "./cart-parts"
import { RING } from "./order-row"

const DATE_OK = /^\d{4}-\d{2}-\d{2}$/

export type OnTick = (id: string, date?: string) => void

export function Money({ item, className }: { item: Item; className?: string }) {
  const tx = useTx()
  const canSee = useCanSeeAmounts()
  if (!canSee || item.value === null || !item.currency) return null
  return <span className={className}>{formatAmount(item.value, item.currency, tx)}</span>
}

/** What the person answers: one of the two dates, or the date on the box (optional) and the square. */
export function Answer({ item, ticked, onTick, onUntick }: { item: Item; ticked?: Ticked; onTick: OnTick; onUntick: (id: string) => void }) {
  const tx = useTx()
  const [value, setValue] = useState("")
  const bad = value !== "" && !DATE_OK.test(value)
  const box = (
    <Tick
      data-testid={ticked ? "receiving-undo" : "receiving-done"}
      checked={!!ticked}
      disabled={!ticked && bad}
      onChange={() => (ticked ? onUntick(item.id) : onTick(item.id, value || undefined))}
      aria-label={item.flag === "expired" ? tx(`${item.product} mis de côté`, `${item.product} set aside`) : tx(`${item.product} vérifié`, `${item.product} checked`)}
    />
  )

  if (ticked) return <><span className="text-sm text-muted-foreground">{ticked.date ? <>{tx("Date notée :", "Date noted:")} <span className="whitespace-nowrap">{ticked.date}</span></> : item.flag === "expired" ? tx("Mis de côté", "Set aside") : tx("Vérifié", "Checked")}</span>{box}</>
  if (item.flag === "expired") return <><span className="text-sm">{tx("Mis de côté ?", "Set aside?")}</span>{box}</>
  if (item.flag === "conflict" && item.dates?.length)
    return (
      <span role="group" aria-label={tx("Quelle date est sur la boîte ?", "Which date is on the box?")} className="flex flex-wrap gap-1.5">
        {item.dates.map((d) => <button key={d} type="button" data-testid="receiving-pick-date" onClick={() => onTick(item.id, d)} className={cn(CHIP, "px-2.5")}>{d}</button>)}
      </span>
    )
  return (
    <>
      <input
        data-testid="receiving-date"
        inputMode="numeric"
        autoComplete="off"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && value && !bad) onTick(item.id, value) }}
        placeholder={tx("AAAA-MM-JJ", "YYYY-MM-DD")}
        aria-label={tx(`Date sur la boîte de ${item.product} (AAAA-MM-JJ)`, `Date on the box of ${item.product} (YYYY-MM-DD)`)}
        aria-invalid={bad}
        className={cn(FIELD, "w-full min-w-0 max-w-[10rem] px-3 text-sm", bad && "outline-2 outline-destructive", RING)}
      />
      {box}
    </>
  )
}

/** The rows to look at, the worst first. A row that is ticked keeps its place until the page is opened again. */
export function ReceivingList({ items, ticks, onTick, onUntick }: { items: Item[]; ticks: Ticks; onTick: OnTick; onUntick: (id: string) => void }) {
  const tx = useTx()
  const [rows] = useState(() => [...items].sort((a, b) => Number(!!ticks[a.id]) - Number(!!ticks[b.id]) || byWorst(a, b)))
  const [shown, setShown] = useState(LINES)

  return (
    <>
      <PackRows data-testid="receiving-list">
        {rows.slice(0, shown).map((item) => {
          const ticked = ticks[item.id]
          return (
            <PackRow
              key={item.id}
              product={item.product}
              data-testid="receiving-card"
              data-flag={item.flag}
              data-checked={ticked ? "true" : "false"}
              figures={
                <>
                  <Figure name={hasLot(item) ? `Lot ${item.batch}` : tx("Sans lot", "No lot")}>
                    {item.flag === "conflict" && item.dates?.length ? tx(`${item.dates.length} dates`, `${item.dates.length} dates`) : item.expiry || tx("Sans date", "No date")}
                  </Figure>
                  <Money item={item} className="mt-1.5 block text-sm text-muted-foreground" />
                </>
              }
              action={<Answer item={item} ticked={ticked} onTick={onTick} onUntick={onUntick} />}
            >
              {!ticked && <Tag tone={item.flag === "expired" ? "red" : "lime"}>{shortWhy(item, tx)}</Tag>}
              {!ticked && <span className="max-w-[46ch] text-sm leading-5">{item.flag === "conflict" ? tx("Quelle date est sur la boîte ?", "Which date is on the box?") : item.action}</span>}
            </PackRow>
          )
        })}
      </PackRows>
      <More id="receiving-more" left={rows.length - shown} onMore={() => setShown(shown + LINES)} />
    </>
  )
}
