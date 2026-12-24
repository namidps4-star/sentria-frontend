"use client"

import { useEffect, useRef } from "react"

import { useT, useTx } from "@/lib/i18n"
import { rowOf, tabsOf } from "@/lib/nav-groups"
import { useReceivingLeft } from "@/lib/use-receiving-left"
import { cn } from "@/lib/utils"
import type { ViewKey } from "./types"

/** The pages that share one sidebar row (lib/nav-groups.ts), above the page. */
export function ViewTabs({ view, onNavigate }: { view: ViewKey; onNavigate: (view: ViewKey) => void }) {
  const t = useT()
  const tx = useTx()
  const receivingLeft = useReceivingLeft()
  const tabs = tabsOf(view)
  const row = useRef<HTMLElement>(null)

  // On a phone four tabs are wider than the screen: the open one is brought into view.
  useEffect(() => {
    const nav = row.current, tab = nav?.querySelector<HTMLElement>("[aria-current=page]")
    if (nav && tab) nav.scrollLeft = tab.offsetLeft - nav.offsetLeft - (nav.clientWidth - tab.clientWidth) / 2
  }, [view])

  if (tabs.length < 2) return null

  return (
    <nav
      ref={row}
      aria-label={t(rowOf(view) === "orders" ? "nav.orders" : "nav.settings")}
      data-testid="view-tabs"
      className="mb-5 flex max-w-full gap-1 overflow-x-auto rounded-full bg-muted p-1 [scrollbar-width:none] sm:w-fit [&::-webkit-scrollbar]:hidden"
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          data-tab={tab.id}
          aria-current={tab.id === view ? "page" : undefined}
          onClick={() => onNavigate(tab.id)}
          className={cn(
            "inline-flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full px-2.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5 sm:text-sm",
            tab.id === view ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {t(tab.label)}
          {tab.id === "receiving" && receivingLeft > 0 && (
            <span
              aria-label={tx(`${receivingLeft} à vérifier`, `${receivingLeft} to check`)}
              className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-bold leading-none text-accent-foreground"
            >
              {receivingLeft}
            </span>
          )}
        </button>
      ))}
    </nav>
  )
}
