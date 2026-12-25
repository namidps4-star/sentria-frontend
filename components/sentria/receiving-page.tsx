"use client"

import { useTx } from "@/lib/i18n"
import { ArrowRight, Check, Download } from "@/lib/icons"
import { formatAmount } from "@/lib/locale"
import { buildCsv, checkedCount, valueLeft, type Saved } from "@/lib/receiving"
import { cn } from "@/lib/utils"
import { ACTION, Alert, BLACK, CartPage, CHIP, FLAT_LINK, Facts, SQUARE, Total } from "./cart-parts"
import { ReceivingFocus } from "./receiving-focus"
import { ReceivingGrid } from "./receiving-grid"
import { ReceivingList, type OnTick } from "./receiving-list"
import { ScannedList } from "./scanned-list"

export type Mode = "list" | "grid" | "focus"

type Props = {
  saved: Saved
  mode: Mode
  /** Another file is being read. */
  busy: boolean
  /** The file is still in memory, so it can be sent again for the alerts. */
  canRaise: boolean
  raising: boolean
  error: string | null
  onMode: (mode: Mode) => void
  onTick: OnTick
  onUntick: (id: string) => void
  onRaise: () => void
  onReplace: () => void
  onNew: () => void
}

/** One delivery: the rows to look at as a list, one by one, or in the table of the whole file. */
export function ReceivingPage({ saved, mode, busy, canRaise, raising, error, onMode, onTick, onUntick, onRaise, onReplace, onNew }: Props) {
  const tx = useTx()
  const { list, ticks, raised } = saved
  const done = checkedCount(list.items, ticks)
  const left = valueLeft(list.items, ticks)
  const none = list.flagged === 0

  const download = () => {
    const url = URL.createObjectURL(new Blob([buildCsv(list.items, ticks)], { type: "text/csv;charset=utf-8" }))
    const a = document.createElement("a")
    a.href = url
    a.download = `receiving-check-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }
  const words: Record<Mode, string> = { list: tx("Retour à la liste", "Back to the list"), grid: tx("Tout le fichier", "The whole file"), focus: tx("Un par un", "One by one") }
  const main: Mode = mode === "focus" ? "list" : "focus"
  const other = (["list", "grid"] as Mode[]).find((m) => m !== mode && m !== main)

  const side = (
    <>
      <Facts
        rows={[
          { name: tx("Lignes lues", "Rows read"), value: list.rows },
          { name: tx("Sans problème", "Good"), value: list.clean },
          ...(none ? [] : [{ name: tx("Vérifiées", "Checked"), value: tx(`${done} sur ${list.flagged}`, `${done} of ${list.flagged}`), id: "receiving-progress" }]),
          ...(left ? [{ name: tx("En jeu", "At stake"), value: formatAmount(left.value, left.currency, tx) }] : []),
        ]}
      />
      {!none && raised !== undefined && (
        <p data-testid="receiving-raised" className="flex items-start gap-2 text-sm font-semibold leading-5">
          <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {raised === 1 ? tx("1 alerte créée dans votre liste d'alertes.", "1 alert created in your alert list.") : tx(`${raised} alertes créées dans votre liste d'alertes.`, `${raised} alerts created in your alert list.`)}
        </p>
      )}
      {!none && raised === undefined && canRaise && (
        <div data-testid="receiving-raise" className="text-sm leading-5">
          <p>{tx("Une alerte par ligne dans votre liste d'alertes ? Les produits périmés peuvent envoyer un SMS à votre numéro.", "One alert per row in your alert list? Expired products may text your phone.")}</p>
          <button type="button" data-testid="receiving-raise-button" onClick={onRaise} disabled={raising} className={cn(CHIP, "mt-3")}>
            {raising ? tx("Création…", "Creating…") : list.flagged === 1 ? tx("Créer 1 alerte", "Create 1 alert") : tx(`Créer ${list.flagged} alertes`, `Create ${list.flagged} alerts`)}
          </button>
        </div>
      )}
      <div className="@4xl:mt-auto">
        {!none && <Total id="receiving-left" words={[tx("lignes", list.flagged - done === 1 ? "row left" : "rows left"), tx("à vérifier", "to check")]} n={list.flagged - done} className="text-[110px]" />}
        {!none && (
          <div className="mt-6 flex gap-1.5">
            <button type="button" data-testid="receiving-export" onClick={download} aria-label={tx("Télécharger la liste (CSV)", "Download the list (CSV)")} title={tx("Télécharger la liste (CSV)", "Download the list (CSV)")} className={SQUARE}><Download className="h-5 w-5" aria-hidden="true" /></button>
            <button type="button" data-testid={`receiving-mode-${main}`} onClick={() => onMode(main)} className={cn(ACTION, BLACK)}>{words[main]}{main === "focus" && <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />}</button>
          </div>
        )}
        <div className="mt-2 flex flex-wrap gap-x-5">
          {!none && other && <button type="button" data-testid={`receiving-mode-${other}`} onClick={() => onMode(other)} className={FLAT_LINK}>{words[other]}</button>}
          <button type="button" onClick={onReplace} disabled={busy} className={FLAT_LINK}>{busy ? tx("Lecture…", "Reading…") : tx("Remplacer le fichier", "Replace the file")}</button>
          <button type="button" data-testid="receiving-new" onClick={onNew} disabled={busy} className={FLAT_LINK}>{tx("Nouvelle livraison", "New delivery")}</button>
        </div>
      </div>
    </>
  )

  return (
    <CartPage
      title={tx("Livraison", "Delivery")}
      sub={
        <>
          {none ? tx("(0) ligne à vérifier", "(0) rows to check") : tx(`(${list.flagged}) ${list.flagged > 1 ? "lignes" : "ligne"} à vérifier`, `(${list.flagged}) ${list.flagged === 1 ? "row" : "rows"} to check`)}
          <span className="block break-words text-sm tracking-normal">{saved.name}</span>
        </>
      }
      quick={!none && <button type="button" data-testid="receiving-quick" onClick={() => onMode(main)} className={cn(CHIP, BLACK, "px-4")}>{words[main]}{main === "focus" && <ArrowRight className="h-4 w-4" aria-hidden="true" />}</button>}
      side={side}
    >
      {error && <div className="mb-5"><Alert id="receiving-error">{error}</Alert></div>}
      {saved.name.startsWith("scan-") && <div className="mb-8"><ScannedList list={list} ticks={ticks} /></div>}
      {none ? (
        <p data-testid="receiving-clean" className="border-t border-border pt-6 text-[17px] font-medium">
          {tx("Aucune ligne à vérifier.", "No row to check.")} {list.rows === 1 ? tx("Le lot et la date sont lisibles.", "The lot and the date can be read.") : tx(`Les ${list.rows} lignes ont un lot et une date lisibles.`, `All ${list.rows} rows have a lot and a readable date.`)}
        </p>
      ) : mode === "grid" ? (
        <ReceivingGrid list={list} ticks={ticks} onTick={onTick} onUntick={onUntick} />
      ) : mode === "focus" ? (
        <ReceivingFocus items={list.items} ticks={ticks} onTick={onTick} />
      ) : (
        <ReceivingList key={saved.at} items={list.items} ticks={ticks} onTick={onTick} onUntick={onUntick} />
      )}
    </CartPage>
  )
}
