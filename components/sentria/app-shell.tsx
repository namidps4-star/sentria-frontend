"use client"

import { readRoleView } from "@/lib/view-as"
import { useSiteVersion } from "@/lib/sites"
import { useIsEmployee } from "@/lib/role"
import { useState, useEffect, useMemo, useRef } from "react"

import { inAccountScope, readSectors } from "@/lib/activities"
import { ALERTS_UPDATED_EVENT } from "@/lib/alerts-event"
import { readList, type ListAnswer } from "@/lib/answer"
import { API_BASE, apiFetch } from "@/lib/api"
import { useCompanyIdentity } from "@/lib/company"
import { fetchAssignments, taskKeyFor } from "@/lib/crm"
import { useT, useTx, type MessageKey } from "@/lib/i18n"
import { useSwapFeed } from "@/lib/use-swap-feed"
import { withOurSector } from "@/lib/sector"
import { DocumentLanguage } from "./document-language"
import { BranchSwapsSheet } from "./branch-swaps-card"
import { Sidebar } from "./sidebar"
import { ViewAsBanner } from "./view-as-banner"
import type { ViewKey } from "./types"
import { Topbar, type Notification } from "./topbar"
import { DashboardView } from "./dashboard-view"
import { CalendarView } from "./calendar-view"
import { SitesView } from "./sites-view"
import { AskView } from "./ask-view"
import { PricingView } from "./pricing-view"
import { ProfileView } from "./profile-view"
import { SettingsView } from "./settings-view"
import { OnboardingView } from "./onboarding-modal"
import { ReportView } from "./report-view"
import { ContractorsView } from "./contractors-view"
import { OrdersView } from "./orders-view"
import { ViewTabs } from "./view-tabs"
import { WholesalerLinksView } from "./wholesaler-links-view"
import { InventoryView } from "./inventory-view"
import { ReceivingView } from "./receiving-view"
import { TrackingView } from "./tracking-view"
import { AdminView } from "./admin-view"
import { UploadPanelHost } from "./upload-panel-host"
import { AnalyticsConsent } from "./analytics-consent"
import { WebVitalsReporter } from "./web-vitals-reporter"
import { track } from "@/lib/analytics"
import { readAccountPlan } from "@/lib/plans"
import { GuideBuddy } from "./guide-buddy"
import { RoboChat } from "./robo-chat"
import { GUIDE_DONE_KEY } from "@/lib/guide-steps"
import type { RoboStart } from "@/lib/robo-chat"

/** What the bell reads of an alert row. */
type BellAlert = {
  id?: string | number | null
  equipment: string
  severity?: string | null
  message?: string | null
  date?: string | null
  sector?: string | null
  alert_key?: string | null
  business_type?: string | null
}

/* Message keys, not labels. app-shell was holding a second copy of
   every view name next to the sidebar's. */
const META: Record<ViewKey, { title: MessageKey; subtitle: MessageKey }> = {
  dashboard: {
    title: "view.dashboard.title",
    subtitle: "view.dashboard.subtitle",
  },
  tracking: {
    title: "view.tracking.title",
    subtitle: "view.tracking.subtitle",
  },
  calendar: {
    title: "view.calendar.title",
    subtitle: "view.calendar.subtitle",
  },
  sites: {
    title: "view.sites.title",
    subtitle: "view.sites.subtitle",
  },
  ask: {
    title: "view.ask.title",
    subtitle: "view.ask.subtitle",
  },
  pricing: {
    title: "view.pricing.title",
    subtitle: "view.pricing.subtitle",
  },
  profile: {
    title: "view.profile.title",
    subtitle: "view.profile.subtitle",
  },
  settings: {
    title: "view.settings.title",
    subtitle: "view.settings.subtitle",
  },
  report: {
    title: "view.report.title",
    subtitle: "view.report.subtitle",
  },
  contractors: {
    title: "view.contractors.title",
    subtitle: "view.contractors.subtitle",
  },
  orders: {
    title: "view.orders.title",
    subtitle: "view.orders.subtitle",
  },
  wholesalers: {
    title: "view.wholesalers.title",
    subtitle: "view.wholesalers.subtitle",
  },
  receiving: {
    title: "view.receiving.title",
    subtitle: "view.receiving.subtitle",
  },
  inventory: {
    title: "view.inventory.title",
    subtitle: "view.inventory.subtitle",
  },
  admin: {
    title: "view.admin.title",
    subtitle: "view.admin.subtitle",
  },
}

/** When the bell was last opened: alerts dated after it are unread. */
const NOTIFICATIONS_SEEN_KEY = "sentria_notifications_seen_at"

export function AppShell({
  email,
  name,
  username,
  onSignOut,
}: {
  email?: string
  name?: string
  username?: string | null
  onSignOut?: () => void
} = {}) {
  const t = useT()

  const [view, setView] = useState<ViewKey>("dashboard")
  /* A bell row asks the dashboard to open that alert's detail. */
  const [alertRequest, setAlertRequest] = useState<{ key: string; equipment: string; date: string } | null>(null)
  // Back from Stripe (BILL-STRIPE): the Plans page says what happened.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("billing")) setView("pricing")
  }, [])
  useEffect(() => track({ name: "view_opened", view }), [view])
  // The site shown (F-SITESCOPE): a change of site starts every page again,
  // so each one reads that site's own settings and data.
  const shownSite = useSiteVersion()
  // SentrIA staff (read at sign-in). Only shows the page: the API checks
  // the flag itself on every admin call.
  const employee = useIsEmployee()
  const [isAdmin, setIsAdmin] = useState(false)
  // While the founder previews the boss or an employee, the staff pages are not
  // shown: the screen reads as that person would (lib/view-as.ts).
  useEffect(() => setIsAdmin(readAccountPlan().isAdmin && !readRoleView()), [])
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const [showOnboarding, setShowOnboarding] = useState(false)
  const [showGuide, setShowGuide] = useState(false)
  // Robo's chat: open from the Help dialog, and the tour it hands over to starts at this step.
  const [showRobo, setShowRobo] = useState(false)
  const [guideStart, setGuideStart] = useState<RoboStart | undefined>(undefined)
  const [collapsed, setCollapsed] = useState(false)

  // The bell (B-22): critical alerts of the account's sectors and
  // activity that nobody has marked handled, newest first. Fetched by the
  // shell, which owns the chrome, and again on every page change so a
  // task closed on the board leaves the bell. A failed read raises no dot
  // for alerts nobody can read, and keeps the list it held, but the list
  // says it could not check: a quiet bell is not "all clear" (L4).
  const tx = useTx()
  const lang = tx("fr", "en")
  const { name: companyName } = useCompanyIdentity()

  const [bellAlerts, setBellAlerts] = useState<Notification[]>([])
  // The last read of the alerts did not answer: what the bell holds is old.
  const [bellUnknown, setBellUnknown] = useState(false)
  const [seenAt, setSeenAt] = useState("")

  /* The bell rings when a critical alert shows up that the bell did not
     hold before and nobody has seen. `knownBell` is what the last good read
     held (null until there was one, so the first read only sets the
     baseline); `bellRing` counts the rings, and the top bar replays the
     animation each time it changes. An upload re-reads the bell at once
     (ALERTS_UPDATED_EVENT) instead of at the next page change. */
  const knownBell = useRef<Set<string> | null>(null)
  const [bellRing, setBellRing] = useState(0)
  const [bellRefresh, setBellRefresh] = useState(0)

  useEffect(() => {
    const refresh = () => setBellRefresh((count) => count + 1)

    window.addEventListener(ALERTS_UPDATED_EVENT, refresh)

    return () => window.removeEventListener(ALERTS_UPDATED_EVENT, refresh)
  }, [])

  useEffect(() => {
    try {
      setSeenAt(localStorage.getItem(NOTIFICATIONS_SEEN_KEY) ?? "")
    } catch {
      setSeenAt("")
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    async function load() {
      const [answer, handled] = await Promise.all([
        apiFetch(`${API_BASE}/alerts?lang=${lang}`)
          .then((r) => readList<BellAlert>(r, "alerts"))
          .catch((): ListAnswer<BellAlert> => ({ ok: false, reason: "network" })),
        companyName
          ? fetchAssignments(companyName).then((result) =>
              result.ok
                ? new Set(
                    result.data
                      .filter((a) => a.status === "done")
                      .map((a) => a.task_key)
                  )
                : new Set<string>()
            )
          : Promise.resolve(new Set<string>()),
      ])

      if (cancelled) return

      // The API answers a failed read with 200 and an empty list: that
      // would empty the bell and read "all clear". Keep what it held.
      setBellUnknown(!answer.ok)
      if (!answer.ok) return

      const alerts = answer.rows.map(withOurSector)

      let businessType: string | null = null

      try {
        businessType = localStorage.getItem("sentria_business_type")
      } catch {
        businessType = null
      }

      const byTask = new Map<string, Notification>()

      for (const a of inAccountScope(alerts, readSectors(), businessType)) {
        if (a?.severity !== "CRITICAL") continue

        const key = taskKeyFor({ ...a, id: String(a.id ?? "") })

        if (handled.has(key)) continue

        const seen = byTask.get(key)

        if (!seen || (a.date ?? "") > seen.date) {
          byTask.set(key, {
            key,
            equipment: String(a.equipment ?? ""),
            message: String(a.message ?? "").trim(),
            date: String(a.date ?? ""),
            sector: a.sector ?? null,
          })
        }
      }

      const fresh = Array.from(byTask.values()).sort((x, y) =>
        y.date.localeCompare(x.date)
      )

      let seenSince = Number.NaN

      try {
        seenSince = Date.parse(localStorage.getItem(NOTIFICATIONS_SEEN_KEY) ?? "")
      } catch {
        seenSince = Number.NaN
      }

      const before = knownBell.current

      if (
        before !== null &&
        fresh.some((n) => {
          const at = Date.parse(n.date)

          return (
            !before.has(n.key) &&
            (!Number.isFinite(seenSince) || (Number.isFinite(at) && at > seenSince))
          )
        })
      ) {
        setBellRing((count) => count + 1)
      }

      knownBell.current = new Set(fresh.map((n) => n.key))

      setBellAlerts(fresh)
    }

    load().catch((err) => {
      console.error("Failed to load the notifications:", err)
    })

    return () => {
      cancelled = true
    }
  }, [lang, companyName, view, bellRefresh])

  /* Branch swaps (F-BRANCHSWAP): the sidebar row and its sheet. The count is
     the swaps that still need someone; the row shows only when this site has
     a swap to send. Read again with the bell (page change, upload, link sent). */
  const swapFeed = useSwapFeed({ lang, companyName, refresh: bellRefresh, site: shownSite, view })
  const [swapsOpen, setSwapsOpen] = useState(false)

  const unreadCount = useMemo(() => {
    const since = Date.parse(seenAt)

    return bellAlerts.filter((n) => {
      const at = Date.parse(n.date)

      return !Number.isFinite(since) || (Number.isFinite(at) && at > since)
    }).length
  }, [bellAlerts, seenAt])

  function markNotificationsSeen() {
    const now = new Date().toISOString()

    setSeenAt(now)

    try {
      localStorage.setItem(NOTIFICATIONS_SEEN_KEY, now)
    } catch {
      /* A blocked localStorage keeps the count for this session only. */
    }
  }

  useEffect(() => {
    const onboarded = localStorage.getItem("sentria_onboarded")

    if (!onboarded) {
      setShowOnboarding(true)
    }
  }, [])

  function handleSearch(value: string) {
    setSearch(value)

    if (value.trim()) {
      setView("dashboard")
    }
  }

  // The shell is exactly the visible screen and never scrolls itself:
  // only <main> scrolls. It is positioned so a hidden absolute element
  // (an sr-only file input, say) is clipped here instead of making the
  // page taller and dragging the whole box when scrolled or focused.
  // h-dvh follows the phone's visible height as its URL bar shows/hides.
  return (
    <div className="relative flex h-dvh overflow-hidden bg-outer text-foreground">
      {/* Corrects the tab title and <html lang> once the operator's
          language is known. Renders nothing. */}
      <DocumentLanguage />
      <UploadPanelHost />
      <AnalyticsConsent />
      <WebVitalsReporter />

      {showOnboarding && (
        <OnboardingView
          name={name}
          onComplete={() => {
            track({ name: "onboarding_done" })
            setShowOnboarding(false)

            // The tour opens by itself once, right after the first setup.
            // Accounts that already finished setup never get it unasked.
            try {
              if (!localStorage.getItem(GUIDE_DONE_KEY)) setShowGuide(true)
            } catch {
              /* No storage: skip the automatic tour; the menu still offers it. */
            }
          }}
        />
      )}

      <GuideBuddy
        open={showGuide}
        onClose={() => setShowGuide(false)}
        view={view}
        start={guideStart}
        onNavigate={(v) => {
          setView(v)
          setSearch("")
        }}
      />

      <RoboChat
        open={showRobo}
        onOpen={() => setShowRobo(true)}
        onClose={() => setShowRobo(false)}
        onShowTour={(start) => {
          setShowRobo(false)
          setGuideStart(start)
          setShowGuide(true)
        }}
      />

      <Sidebar
        onStartTour={() => {
          setGuideStart(undefined)
          setShowGuide(true)
        }}
        onAskRobo={() => setShowRobo(true)}
        active={view}
        onNavigate={(v) => {
          setView(v)
          setSearch("")
        }}
        open={open}
        onClose={() => setOpen(false)}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((current) => !current)}
        email={email}
        name={name}
        username={username}
        onSignOut={onSignOut}
        isAdmin={isAdmin}
        swaps={swapFeed.total + swapFeed.incoming.length > 0 ? { open: swapFeed.open, total: swapFeed.total, onOpen: () => setSwapsOpen(true) } : undefined}
      />

      <BranchSwapsSheet open={swapsOpen && swapFeed.total + swapFeed.incoming.length > 0} alerts={swapFeed.alerts} incoming={swapFeed.incoming} onClose={() => setSwapsOpen(false)} />

      <div
        className={[
          "flex min-w-0 flex-1 flex-col p-2 transition-all duration-300",
          "lg:py-3 lg:pl-0 lg:pr-3",
          collapsed ? "lg:ml-[92px]" : "lg:ml-[274px]",
        ].join(" ")}
      >
        <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-[28px] border border-border bg-canvas shadow-lg">
          <ViewAsBanner />
          <div className="shrink-0">
            <Topbar
              title={t(META[view].title)}
              subtitle={t(META[view].subtitle)}
              onMenu={() => setOpen(true)}
              search={search}
              onSearch={handleSearch}
              unreadCount={unreadCount}
              ring={bellRing}
              notifications={bellAlerts}
              notificationsUnknown={bellUnknown}
              onNotificationsOpen={markNotificationsSeen}
              onOpenTracking={() => setView("tracking")}
              onOpenAlert={(n) => {
                setAlertRequest({ key: n.key, equipment: n.equipment, date: n.date })
                setView("dashboard")
              }}
              onOpenSites={() => setView("sites")}
              onAskRobo={() => setShowRobo(true)}
            />
          </div>

          <main key={shownSite ?? "no-site"} className="flex-1 overflow-y-auto p-4 lg:p-8">
            <ViewTabs view={view} onNavigate={setView} />
            {view === "dashboard" && (
              <DashboardView
                search={search}
                onNavigate={setView}
                alertRequest={alertRequest}
                onAlertRequestHandled={() => setAlertRequest(null)}
              />
            )}
            {view === "tracking" && <TrackingView />}
            {view === "calendar" && <CalendarView />}
            {view === "sites" && !employee && <SitesView onNavigate={setView} />}
            {view === "ask" && (
              <AskView name={name} email={email} openCritical={bellAlerts} onNavigate={setView} />
            )}
            {view === "pricing" && <PricingView />}
            {view === "profile" && <ProfileView onNavigate={setView} username={username} email={email} />}
            {view === "settings" && <SettingsView />}
            {view === "report" && <ReportView />}
            {view === "contractors" && (
              <ContractorsView onNavigate={setView} />
            )}
            {view === "orders" && <OrdersView onNavigate={setView} />}
            {view === "wholesalers" && <WholesalerLinksView />}
            {view === "receiving" && <ReceivingView />}
            {view === "inventory" && <InventoryView onNavigate={setView} />}
            {view === "admin" && isAdmin && <AdminView />}
          </main>
        </div>
      </div>
    </div>
  )
}