import type { ViewKey } from "@/components/sentria/types"
import type { MessageKey } from "@/lib/i18n"
import { wholesalerDepartments } from "@/lib/wholesalers"

/* One sidebar row for pages that belong together (NAV-GROUPS): the row opens the first page, and the pages show as tabs
 * above it. Each page keeps its own ViewKey, so a link to it (onNavigate("wholesalers")) still works. A new page about
 * orders or the account goes here, not in the sidebar. */

type Group = { id: ViewKey; tabs: { id: ViewKey; label: MessageKey }[] }

const GROUPS: Group[] = [
  {
    id: "orders",
    tabs: [
      { id: "orders", label: "tab.orders" },
      { id: "receiving", label: "nav.receiving" },
      { id: "inventory", label: "nav.inventory" },
      { id: "wholesalers", label: "nav.wholesalers" },
    ],
  },
  {
    id: "settings",
    tabs: [
      { id: "settings", label: "tab.settings" },
      { id: "profile", label: "nav.profile" },
      { id: "pricing", label: "nav.pricing" },
    ],
  },
]

/** The sidebar row a page belongs to: its own, when it is in no group. */
export const rowOf = (view: ViewKey): ViewKey => GROUPS.find((g) => g.tabs.some((tab) => tab.id === view))?.id ?? view

/** The tabs shown above a page; none for a page on its own. The order check and the stock count read a pharmacy's lists only. */
export function tabsOf(view: ViewKey) {
  const tabs = GROUPS.find((g) => g.id === rowOf(view))?.tabs ?? []
  const departments = wholesalerDepartments()

  return departments.length && !departments.includes("pharmacie") ? tabs.filter((tab) => tab.id !== "orders" && tab.id !== "inventory") : tabs
}

/** The page a sidebar row opens. */
export const firstOf = (row: ViewKey): ViewKey => tabsOf(row)[0]?.id ?? row

/** The page's own name, for a message sent from it. */
export const labelOf = (view: ViewKey): MessageKey | undefined =>
  view === rowOf(view) ? undefined : GROUPS.flatMap((g) => g.tabs).find((tab) => tab.id === view)?.label
