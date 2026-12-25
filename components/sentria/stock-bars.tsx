"use client"

import type { CSSProperties } from "react"

import { useTx } from "@/lib/i18n"
import { waitForEntrance } from "@/lib/motion"
import { cn } from "@/lib/utils"
import { AssetArt, type AlertAsset } from "./alert-parts"
import { BIG } from "./cart-parts"

export type StockBar = AlertAsset & {
  stock: number
  min: number
  /** When the reading was taken, already formatted. */
  date: string
}

/** Each item against its own minimum. Every bar is scaled to its own minimum, so one mark sits at the same place on all of
 *  them: a bar that stops short of it is below. The track runs to twice the minimum. The colour is the alert's severity. */
export function StockBars({ rows, locale }: { rows: StockBar[]; locale: string }) {
  const tx = useTx()
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })

  return (
    <div className="@container mt-3">
    <ul data-chart="stock" aria-label={tx("Stock face au minimum", "Stock against its minimum")} className="grid gap-x-10 @3xl:grid-cols-2">
      {rows.map((row, index) => {
        const below = row.stock < row.min
        const name = row.equipment
        return (
          <li key={name} data-stock-row="" data-below={below} className="grid grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-x-3.5 border-b border-border py-3.5">
            <AssetArt alert={row} className="h-16 w-16" />
            <div className="min-w-0">
              <p className="flex items-baseline justify-between gap-3">
                <span data-stock-name="" className="min-w-0 break-words text-[17px] font-medium leading-tight tracking-tight">{name}</span>
                <span className="shrink-0 text-[13px] text-muted-foreground">{row.date}</span>
              </p>
              <div className="relative mt-3.5 h-2.5 bg-muted" aria-hidden="true">
                <div
                  ref={waitForEntrance}
                  className={cn("t-reveal-x h-full", row.severity === "CRITICAL" ? "bg-[var(--tag-critical-bg)]" : "bg-[var(--tag-watch-bg)]")}
                  style={{ width: `${Math.min(1, row.stock / (row.min * 2)) * 100}%`, "--grow-delay": `${Math.min(index, 6) * 70}ms` } as CSSProperties}
                  data-stock-bar=""
                />
                <span className="absolute -bottom-1.5 -top-1.5 left-1/2 w-0.5 -translate-x-1/2 bg-foreground" data-stock-min="" />
              </div>
            </div>
            <p data-stock-figures="" className="min-w-[5.25rem] text-right">
              <span className={cn(BIG, "text-[40px] leading-none")}>{number.format(row.stock)}</span>
              <span className="text-sm font-semibold text-muted-foreground">{" / "}{number.format(row.min)}</span>
              <span className="sr-only">{" "}{below ? tx("sous le minimum", "below the minimum") : tx("au-dessus du minimum", "above the minimum")}</span>
            </p>
          </li>
        )
      })}
    </ul>
    </div>
  )
}
