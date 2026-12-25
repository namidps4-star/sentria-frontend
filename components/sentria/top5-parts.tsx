import { Check, Shield, TrendingUp, X } from "@/lib/icons"
import { useTx } from "@/lib/i18n"
import { formatAmount } from "@/lib/locale"
import { useCanSeeAmounts } from "@/lib/use-plan"
import { AMOUNT_WORDS, amountKind, valueAtRisk, type AlertParams } from "@/lib/value-at-risk"
import { cn } from "@/lib/utils"
import { AssetArt, Meters, type AlertAsset } from "./alert-parts"
import { ACTION, BIG, BLACK, LIME } from "./cart-parts"
import { LossTag, SeverityTag } from "./status-tag"

/* The five priorities: the first in a black box, the others in grey ones. */

export type Priority = {
  asset: AlertAsset
  category: string
  action: string
  risk: number | null
  confidence: number
  recurrence: number
  params?: AlertParams
  /** What was done about it, and when. */
  done?: { status: "done" | "dismissed"; at: string }
  onDone: () => void
  onDismiss: () => void
}

function Buttons({ item, lead }: { item: Priority; lead?: boolean }) {
  const tx = useTx()
  const dismiss = tx("Ignorer", "Dismiss")
  return (
    <div className="flex gap-1.5">
      <button type="button" onClick={item.onDone} className={cn(ACTION, lead ? LIME : `${BLACK} text-base`)}>
        {tx("Traité", "Handled")}
        <Check className="h-5 w-5 shrink-0" aria-hidden="true" />
      </button>
      <button type="button" onClick={item.onDismiss} aria-label={dismiss} title={dismiss} className={cn(ACTION, "w-14 flex-none", lead ? "bg-white/10 text-sidebar-foreground" : "bg-card text-foreground")}>
        <X className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  )
}

const Often = ({ children, lead }: { children: string; lead?: boolean }) => (
  <span className={cn("inline-flex items-center gap-1 text-[13px] font-semibold", lead ? "text-sidebar-foreground" : "text-foreground")}>
    <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
    {children}
  </span>
)

/** The money behind the first one, on a plan that shows amounts. Only an expired product is already lost. */
function Lost({ item }: { item: Priority }) {
  const tx = useTx()
  const canSee = useCanSeeAmounts()
  const risk = valueAtRisk(item.params)
  if (!risk || !canSee) return null
  const amount = `${risk.estimate ? "≈ " : ""}${formatAmount(risk.value, risk.currency, tx)}`
  const words = AMOUNT_WORDS[amountKind(item.asset.alert_key)]
  return (
    <span data-money="" title={tx(words.basis.fr, words.basis.en)} className="font-semibold tabular-nums text-sidebar-foreground">
      {item.asset.alert_key === "health.expiry.expired_value"
        ? tx(`Vous perdez ${amount}`, `You lose ${amount}`)
        : `${amount} ${tx(words.caption.fr, words.caption.en)}`}
    </span>
  )
}

export function Top5Lead({ item, why, impact, error }: { item: Priority; why: string; impact: string; error: string | null }) {
  const tx = useTx()
  const { asset, done } = item
  return (
    <div data-testid="top5-lead" className="flex min-w-0 flex-col border border-sidebar-border bg-sidebar p-5 text-sidebar-foreground sm:p-6">
      <div className="flex items-start justify-between">
        <span aria-hidden="true" data-rank="" className={cn(BIG, "text-[64px] leading-[0.86]")}>1</span>
        <AssetArt alert={asset} tone="dark" className="h-[7.5rem] w-[7.5rem]" />
      </div>
      <p className={cn(BIG, "mt-5 break-words text-[40px] leading-none")}>{asset.equipment}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm text-sidebar-foreground/65">
        <SeverityTag severity={asset.severity} tx={tx} size="sm" />
        <span>{item.category}</span>
        <Lost item={item} />
        <LossTag params={item.params} tx={tx} size="sm" />
        {item.recurrence > 1 && <Often lead>{tx(`${item.recurrence}x cette semaine`, `${item.recurrence}x this week`)}</Often>}
      </div>
      <Meters large help risk={item.risk} confidence={item.confidence} critical={asset.severity === "CRITICAL"} className="mt-6" />
      <div className={cn(LIME, "mt-5 p-4")}>
        <p className="text-sm font-semibold">{tx("À faire maintenant", "Do this now")}</p>
        <p className="mt-1 text-lg font-semibold leading-snug tracking-tight">{item.action}</p>
      </div>
      <p className="mt-4 text-sm leading-relaxed text-sidebar-foreground/75">{why}</p>
      <p className="mt-2 flex items-start gap-1.5 text-[13px] leading-snug text-sidebar-foreground/65">
        <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {impact}
      </p>
      <div className="mt-auto pt-5">
        {error && <p role="alert" className="mb-2.5 bg-[var(--tag-critical-bg)] px-3 py-2 text-[13px] leading-snug text-[var(--tag-critical-fg)]">{error}</p>}
        {done ? (
          <div role="status" className="bg-white/10 px-4 py-3">
            <p className="flex items-center gap-1.5 text-sm font-semibold"><Check className="h-4 w-4 text-brand" aria-hidden="true" />{tx("Résultat", "Outcome")}</p>
            <p className="mt-1 text-sm leading-snug text-sidebar-foreground/85">
              {done.status === "done"
                ? tx(`Traité à ${done.at}. SentrIA continue de surveiller cet actif pour confirmer l'effet.`, `Handled at ${done.at}. SentrIA keeps watching this asset to confirm the effect.`)
                : tx(`Écarté à ${done.at}. Réapparaîtra si le signal s'aggrave.`, `Dismissed at ${done.at}. It will come back if the signal worsens.`)}
            </p>
          </div>
        ) : <Buttons item={item} lead />}
      </div>
    </div>
  )
}

/** Priorities 2 to 5. Narrow: the meters and the buttons stand under the name. */
export function Top5Row({ item, rank }: { item: Priority; rank: number }) {
  const tx = useTx()
  const { asset, done } = item
  return (
    <div data-testid="top5-row" className="@container flex min-w-0 flex-1 flex-col justify-center bg-muted p-4">
      <div className="grid grid-cols-[2.25rem_4rem_minmax(0,1fr)] items-center gap-x-3 gap-y-3.5 @2xl:grid-cols-[1.75rem_4rem_minmax(0,1fr)_11.5rem_auto] @2xl:gap-x-3.5">
        <span aria-hidden="true" data-rank="" className={cn(BIG, "text-5xl leading-[0.86]")}>{rank}</span>
        <AssetArt alert={asset} tone="grey" className="h-16 w-16" />
        <div className="flex min-w-0 flex-col items-start gap-1.5">
          <p className="max-w-full break-words text-[17px] font-medium leading-tight tracking-tight">{asset.equipment}</p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            <SeverityTag severity={asset.severity} tx={tx} size="sm" />
            <span>{item.category}</span>
            {item.recurrence > 1 && <Often>{tx(`${item.recurrence} jours cette semaine`, `${item.recurrence} days this week`)}</Often>}
          </div>
          <p className="max-w-full break-words text-sm leading-snug">{item.action}</p>
        </div>
        <Meters risk={item.risk} confidence={item.confidence} critical={asset.severity === "CRITICAL"} className="col-span-3 @2xl:col-span-1" />
        <div className="col-span-3 @2xl:col-span-1">
          {done ? (
            <span role="status" className="flex min-h-14 items-center justify-center gap-1.5 bg-card px-4 text-sm font-semibold">
              <Check className="h-4 w-4" aria-hidden="true" />
              {done.status === "done" ? tx(`Traité à ${done.at}`, `Handled at ${done.at}`) : tx(`Écarté à ${done.at}`, `Dismissed at ${done.at}`)}
            </span>
          ) : <Buttons item={item} />}
        </div>
      </div>
    </div>
  )
}
