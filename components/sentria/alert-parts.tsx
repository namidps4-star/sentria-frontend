import type { ReactNode } from "react"

import { alertIconName } from "@/lib/alert-icons"
import { confidenceWord } from "@/lib/confidence"
import { medicineOf } from "@/lib/health-priorities"
import { useTx } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { AlertIcon } from "./alert-icon"
import { BIG } from "./cart-parts"
import { OrderPack } from "./order-pack"
import { TermHelp } from "./term-help"

/* What the Top 5, the alerts table and the open alert share: the picture of what it is about, and its two meters. */

export type AlertAsset = { equipment: string; severity: string; sector?: string | null; alert_key?: string | null; message?: string | null }

/** Stock and expiry alerts in health are about a product; a fridge or a machine is not, and keeps its icon. */
const isProduct = (a: AlertAsset) => a.sector === "health" && ["pill", "expiry"].includes(alertIconName(a))

/** A drawing of the pack for a product, else the alert's icon in a square. */
export function AssetArt({ alert, className, tone = "light" }: { alert: AlertAsset; className?: string; tone?: "light" | "grey" | "dark" }) {
  if (isProduct(alert)) return <span className={cn("block shrink-0", className)}><OrderPack name={medicineOf(alert)} /></span>
  return (
    <AlertIcon
      alert={alert}
      className={cn("rounded-none [&_svg]:h-1/2 [&_svg]:w-1/2", tone === "dark" ? "bg-white/10 text-sidebar-foreground" : tone === "grey" && "bg-card", className)}
    />
  )
}

/** A risk score out of 100. An old API sent a share of 1. Null when the alert has none: a dash, never a guess. */
export const riskPct = (score: number | null | undefined) =>
  typeof score === "number" ? Math.round(score > 1 ? Math.min(score, 100) : score * 100) : null

function Meter({ name, value, unit, word, bar, large, title, id }: { name: ReactNode; value: number | null; unit: string; word?: string; bar: string; large?: boolean; title: string; id: string }) {
  return (
    <div className="min-w-0" title={title} data-meter={id}>
      <p className={cn("flex flex-wrap items-center justify-between gap-x-1 text-[13px] sm:text-sm", large ? "text-sidebar-foreground/65" : "text-muted-foreground")}>
        <span className="flex items-center gap-1">{name}</span>
        {word && <span className="font-semibold text-sidebar-foreground">{word}</span>}
      </p>
      <p className={cn("flex items-baseline gap-1", large ? "mt-3" : "mt-1.5")}>
        <span className={cn(BIG, large ? "text-[72px] sm:text-[84px]" : "text-[34px]", "leading-[0.86] sm:leading-[0.86]")}>{value ?? "—"}</span>
        {value !== null && <span className={cn("font-semibold", large ? "text-lg text-sidebar-foreground/65" : "text-[13px] text-muted-foreground")}>{unit}</span>}
      </p>
      <span aria-hidden="true" className={cn("block", large ? "mt-3 h-2 bg-white/20" : "mt-2 h-[5px] bg-foreground/15")}>
        <span data-meter-bar="" className={cn("block h-full", bar)} style={{ width: `${value ?? 0}%` }} />
      </span>
    </div>
  )
}

/** Risk and confidence side by side. `large` is for the black boxes. */
export function Meters({ risk, confidence, critical, large, help, className }: { risk: number | null; confidence: number | null; critical: boolean; large?: boolean; help?: boolean; className?: string }) {
  const tx = useTx()
  return (
    <div data-alert-numbers="" className={cn("grid grid-cols-2 items-end", large ? "gap-5" : "gap-4", className)}>
      <Meter
        id="risk"
        name={tx("Risque", "Risk")}
        value={risk}
        unit="/100"
        large={large}
        bar={critical ? "bg-[var(--tag-critical-bg)]" : "bg-[var(--tag-watch-bg)]"}
        title={risk === null
          ? tx("Pas encore de score de risque pour cette alerte", "No risk score for this alert yet")
          : tx("Gravité du problème lui-même, calculée à partir des mesures brutes", "How severe the problem itself is, computed from the raw measurements")}
      />
      <Meter
        id="confidence"
        name={<>{tx("Confiance", "Confidence")}{help && <TermHelp term="confidence" />}</>}
        value={confidence}
        unit="%"
        word={large && confidence !== null ? confidenceWord(confidence, tx) : undefined}
        large={large}
        bar={large ? "bg-brand" : "bg-foreground"}
        title={tx("À quel point SentrIA est sûr que cette alerte mérite votre attention", "How sure SentrIA is that this alert deserves your attention")}
      />
    </div>
  )
}

/** The title of a part of the dashboard: large and light, a grey line under it, and its buttons on the right. */
export function PartHead({ title, sub, long, children }: { title: ReactNode; sub?: ReactNode; /** A long title is smaller on a phone. */ long?: boolean; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h3 className={cn(BIG, "-ml-0.5 sm:text-[52px]", long ? "text-[33px]" : "text-[40px]", "leading-none sm:leading-none")}>{title}</h3>
        {sub && <div className="mt-2 text-base leading-snug tracking-tight text-muted-foreground">{sub}</div>}
      </div>
      {children && <div className="flex max-w-full flex-wrap max-sm:w-full items-center gap-1.5">{children}</div>}
    </div>
  )
}
