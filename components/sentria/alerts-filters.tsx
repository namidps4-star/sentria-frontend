"use client"

import { useTx } from "@/lib/i18n"
import { ArrowUpRight, ChevronDown, Search } from "@/lib/icons"
import { cn } from "@/lib/utils"
import { BLACK, CHIP, FIELD } from "./cart-parts"
import { RING } from "./order-row"

export type StatusFilter = "all" | "critical" | "warning"
export type PeriodPreset = "all" | "7" | "30" | "90" | "custom"

function Pick<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (value: T) => void; options: [T, string][] }) {
  return (
    <span className="relative inline-flex max-sm:min-w-[calc(50%-0.1875rem)] max-sm:flex-1">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className={cn("h-11 w-full cursor-pointer appearance-none border-0 pl-3 pr-9 text-sm font-semibold hover:opacity-80", RING, value === "all" ? "bg-muted text-foreground" : BLACK)}
      >
        {options.map(([id, words]) => <option key={id} value={id} className="bg-card text-foreground">{words}</option>)}
      </select>
      <ChevronDown aria-hidden="true" className={cn("pointer-events-none absolute right-3 top-3.5 h-4 w-4", value !== "all" && "text-background")} />
    </span>
  )
}

/** Status, period, search and "See all", beside the title of the alerts. */
export function AlertsFilters({ status, onStatus, period, onPeriod, from, to, onFrom, onTo, badRange, search, onSearch, onSeeAll }: {
  status: StatusFilter
  onStatus: (value: StatusFilter) => void
  period: PeriodPreset
  onPeriod: (value: PeriodPreset) => void
  from: string
  to: string
  onFrom: (value: string) => void
  onTo: (value: string) => void
  badRange: boolean
  search: string
  onSearch: (value: string) => void
  onSeeAll: () => void
}) {
  const tx = useTx()
  const words = tx("Rechercher une alerte...", "Search an alert...")
  const date = cn(FIELD, "px-3 text-sm", RING, badRange && "ring-2 ring-destructive")
  return (
    <>
      <Pick<StatusFilter>
        label={tx("Filtrer par statut", "Filter by status")}
        value={status}
        onChange={onStatus}
        options={[["all", tx("Tous les statuts", "All statuses")], ["critical", tx("Critiques", "Critical")], ["warning", tx("Attention", "Warnings")]]}
      />
      <Pick<PeriodPreset>
        label={tx("Filtrer par période", "Filter by period")}
        value={period}
        onChange={onPeriod}
        options={[
          ["all", tx("Toutes les dates", "All dates")],
          ["7", tx("7 derniers jours", "Last 7 days")],
          ["30", tx("30 derniers jours", "Last 30 days")],
          ["90", tx("90 derniers jours", "Last 90 days")],
          ["custom", tx("Dates personnalisées", "Custom dates")],
        ]}
      />
      {period === "custom" && (
        <>
          <input type="date" aria-label={tx("Du", "From")} aria-invalid={badRange} value={from} onChange={(e) => onFrom(e.target.value)} className={date} />
          <input type="date" aria-label={tx("Au", "To")} aria-invalid={badRange} value={to} min={from || undefined} onChange={(e) => onTo(e.target.value)} className={date} />
        </>
      )}
      <span className="relative inline-flex max-sm:min-w-0 max-sm:flex-1">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
        <input type="text" aria-label={words} value={search} onChange={(e) => onSearch(e.target.value)} placeholder={words} className={cn(FIELD, "w-52 pl-9 pr-3 text-sm max-sm:w-full", RING)} />
      </span>
      <button type="button" onClick={onSeeAll} className={CHIP}>
        {tx("Tout voir", "See all")}
        <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </>
  )
}
