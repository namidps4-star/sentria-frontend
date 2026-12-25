"use client"

import { useMemo, useState } from "react"

import { shortDate } from "@/lib/gs1"
import { useTx } from "@/lib/i18n"
import { tableOf, type Ticks, type Worklist } from "@/lib/receiving"
import { StatusTag } from "./status-tag"

const PAGE = 25

/** What the phone scanned, every line, the way it was read. The board below keeps only the lines to fix. */
export function ScannedList({ list, ticks }: { list: Worklist; ticks: Ticks }) {
  const tx = useTx()
  const { rows } = useMemo(() => tableOf(list), [list])
  const [page, setPage] = useState(0)
  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const at = Math.min(page, pages - 1)
  const boxes = rows.reduce((sum, r) => sum + (Number.parseInt(r.quantity, 10) || 0), 0)
  const date = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? shortDate(iso) : iso)

  return (
    <section data-testid="scanned-list" className="rounded-[28px] border border-border bg-card p-2 sm:p-3">
      <div className="px-4 pb-2 pt-3">
        <h3 className="font-heading text-xl font-bold">{tx("Ce que vous avez scanné", "What you scanned")}</h3>
        <p data-testid="scanned-count" className="mt-1 text-sm tabular-nums text-muted-foreground">
          {tx(`${rows.length} ${rows.length > 1 ? "lignes" : "ligne"}, ${boxes} ${boxes > 1 ? "boîtes" : "boîte"} · ${list.clean} sans problème, ${list.flagged} à vérifier`, `${rows.length} ${rows.length === 1 ? "line" : "lines"}, ${boxes} ${boxes === 1 ? "box" : "boxes"} · ${list.clean} fine, ${list.flagged} to check`)}
        </p>
      </div>
      <ul>
        {rows.slice(at * PAGE, at * PAGE + PAGE).map((r) => {
          const fixed = r.item !== null && ticks[r.item] !== undefined
          return (
            <li key={`${r.row}-${r.item ?? "ok"}`} data-testid="scanned-line" data-state={r.flag && !fixed ? "check" : "fine"} className="flex items-center gap-3 border-t border-border px-4 py-3.5">
              <div className="min-w-0 flex-1">
                <p className="break-words text-base font-semibold">{r.product}</p>
                <p className="text-sm text-muted-foreground">
                  {r.batch ? tx(`Lot ${r.batch}`, `Lot ${r.batch}`) : tx("Sans lot", "No lot")} · {r.expiry ? date(r.expiry) : tx("sans date", "no date")}
                </p>
              </div>
              <strong className="text-lg tabular-nums">{r.quantity}</strong>
              <span className="hidden w-32 shrink-0 justify-end sm:flex">
                {r.flag && !fixed ? <StatusTag tone="danger">{tx("À vérifier", "To check")}</StatusTag> : fixed ? <StatusTag tone="success">{tx("Vérifié", "Checked")}</StatusTag> : <StatusTag tone="success">{tx("Lu, sans problème", "Read, fine")}</StatusTag>}
              </span>
            </li>
          )
        })}
      </ul>
      {pages > 1 && (
        <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm">
          <button type="button" disabled={at === 0} onClick={() => setPage(at - 1)} className="min-h-11 font-semibold underline underline-offset-4 disabled:opacity-40">{tx("Précédent", "Previous")}</button>
          <span className="tabular-nums text-muted-foreground">{at + 1} / {pages}</span>
          <button type="button" disabled={at >= pages - 1} onClick={() => setPage(at + 1)} className="min-h-11 font-semibold underline underline-offset-4 disabled:opacity-40">{tx("Suivant", "Next")}</button>
        </div>
      )}
    </section>
  )
}
