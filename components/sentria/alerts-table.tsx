"use client"

import { useState, type ReactNode } from "react"

import { useTx } from "@/lib/i18n"
import type { AlertParams } from "@/lib/value-at-risk"
import { cn } from "@/lib/utils"
import { AssetArt, type AlertAsset } from "./alert-parts"
import { More } from "./cart-parts"
import { RelativeTime } from "./relative-time"
import { DemotedTag, LossTag, SeverityTag, ValueTag } from "./status-tag"

type Row = AlertAsset & { date: string; message: string; params?: AlertParams }

/** How many alerts show before "Show more", and how many each press adds. */
const STEP = 10

/* The alerts, one a line. On a phone each line stacks: the picture on the left, the rest beside it.
 * The roles are written out because a table cell drawn as a grid loses its own. */
export function AlertsTable({ alerts, openKey, onOpen, sectorOf, locale, empty }: {
  alerts: Row[]
  /** The open line, as `equipment-date`. */
  openKey: string | null
  onOpen: (key: string | null) => void
  sectorOf: (sector: string | null | undefined) => string
  locale: string
  empty: ReactNode
}) {
  const tx = useTx()
  const [limit, setLimit] = useState(STEP)
  const keyOf = (a: Row) => `${a.equipment}-${a.date}`
  // The open line is always on screen, wherever it was opened from.
  const shown = alerts.slice(0, Math.max(limit, alerts.findIndex((a) => keyOf(a) === openKey) + 1))
  const head = "border-b-2 border-brand pb-2.5 pr-3 text-left text-sm font-normal text-muted-foreground"
  const cell = "min-w-0 @xl:border-b @xl:border-border @xl:py-3 @xl:pr-3 @xl:align-middle"

  return (
    <div className="@container min-w-0">
      <table role="table" className="block w-full border-separate border-spacing-0 @xl:table">
        <thead role="rowgroup" className="sr-only @xl:not-sr-only @xl:table-header-group">
          <tr role="row">
            <th role="columnheader" scope="col" className={cn(head, "pl-2 @xl:w-[38%]")}>{tx("Actif", "Asset")}</th>
            <th role="columnheader" scope="col" className={head}>{tx("Message", "Message")}</th>
            <th role="columnheader" scope="col" className={head}>{tx("Sévérité", "Severity")}</th>
            <th role="columnheader" scope="col" className={head}>{tx("Date", "Date")}</th>
          </tr>
        </thead>
        <tbody role="rowgroup" className="block border-t border-border @xl:table-row-group @xl:border-t-0">
          {shown.map((alert, i) => {
            const key = keyOf(alert)
            const open = key === openKey
            const quiet = open ? "text-background/70" : "text-muted-foreground"
            return (
              <tr
                role="row"
                key={`${key}-${i}`}
                onClick={() => onOpen(open ? null : key)}
                className={cn(
                  "grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1.5 border-b border-border py-3.5 transition-colors @xl:table-row",
                  open ? "bg-foreground px-3 text-background" : "hover:bg-muted"
                )}
              >
                <td role="cell" className={cn(cell, "col-span-2 @xl:pl-2")}>
                  <span className="flex items-center gap-3.5">
                    <AssetArt alert={alert} className="h-16 w-16" />
                    <span className="min-w-0">
                      <span className="block break-words text-[17px] font-medium leading-tight tracking-tight">{alert.equipment}</span>
                      <span className={cn("mt-1 block text-sm first-letter:uppercase", quiet)}>{sectorOf(alert.sector)}</span>
                    </span>
                  </span>
                </td>
                <td role="cell" className={cn(cell, "col-span-2 break-words pl-[4.875rem] text-sm leading-normal @xl:pl-0")}>{alert.message}</td>
                <td role="cell" className={cn(cell, "pl-[4.875rem] @xl:pl-0")}>
                  <span className="flex flex-wrap items-center gap-1.5 @xl:flex-col @xl:items-start">
                    <SeverityTag severity={alert.severity} tx={tx} size="sm" />
                    <ValueTag params={alert.params} tx={tx} size="sm" />
                    <LossTag params={alert.params} tx={tx} size="sm" />
                    <DemotedTag params={alert.params} tx={tx} size="sm" />
                  </span>
                </td>
                <td role="cell" className={cn(cell, "self-center whitespace-nowrap text-sm", quiet)}>
                  <RelativeTime date={alert.date} fullDate={new Date(alert.date).toLocaleString(locale)} />
                </td>
              </tr>
            )
          })}
          {alerts.length === 0 && (
            <tr role="row" className="block @xl:table-row">
              <td role="cell" colSpan={4} className="block py-8 text-sm text-muted-foreground @xl:table-cell @xl:px-2">{empty}</td>
            </tr>
          )}
        </tbody>
      </table>
      <More id="alerts-more" left={alerts.length - shown.length} onMore={() => setLimit(shown.length + STEP)} />
    </div>
  )
}
