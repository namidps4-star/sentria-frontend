"use client"

import { useState } from "react"

import { useTx } from "@/lib/i18n"
import type { ReadRow, UploadState } from "@/lib/upload"
import { fieldLabel } from "@/lib/upload-fields"
import { setUploadPanel } from "@/lib/upload-panel"

const PAGE = 5

/** "Check what we read": the rows a model read from a PDF or a photo, to correct before they count.
 *  A misread digit would raise a false stock alert, so nothing is imported until the person confirms.
 *  Confirming sends these rows as a CSV, not the picture again. */
export function ReadReview({ title, state }: { title: string; state: UploadState }) {
  const tx = useTx()
  const [rows, setRows] = useState<ReadRow[]>(() => state.readRows ?? [])
  const [page, setPage] = useState(0)
  const [busy, setBusy] = useState(false)

  if (!state.confirmRead) return null

  const columns = Array.from(new Set(rows.flatMap((r) => Object.keys(r))))
  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE)
  const confirm = state.confirmRead

  const edit = (index: number, column: string, value: string) =>
    setRows((current) => current.map((r, i) => (i === index ? { ...r, [column]: value } : r)))

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/40 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label={tx("Vérifier ce qui a été lu", "Check what was read")} data-testid="read-review">
      <div className="squircle max-h-[calc(100dvh-2rem)] w-full max-w-2xl overflow-y-auto rounded-[34px] border border-border bg-card p-6 text-card-foreground shadow-2xl">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {tx("Import", "Import")}
          {title ? ` · ${title}` : ""}
        </p>
        <h3 className="font-heading text-xl font-bold tracking-tight">{tx("Vérifier ce qui a été lu", "Check what was read")}</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {tx(
            `SentrIA a lu ${rows.length} lignes dans ${state.fileName ?? "le fichier"}. Une photo ou un PDF peut être mal lu : corrigez ce qui est faux avant d'importer. Rien n'est enregistré avant.`,
            `SentrIA read ${rows.length} rows from ${state.fileName ?? "the file"}. A photo or a PDF can be misread: fix anything wrong before importing. Nothing is saved before that.`
          )}
        </p>

        <ul className="mt-4 space-y-2" data-testid="read-rows">
          {shown.map((row, offset) => {
            const index = page * PAGE + offset

            return (
              <li key={index} className="rounded-2xl bg-muted p-3">
                <div className="grid grid-cols-2 gap-2">
                  {columns.map((column) => (
                    <label key={column} className={column === "medicine_name" || column === "product_name" ? "col-span-2" : ""}>
                      <span className="block text-[11px] font-semibold text-muted-foreground">{fieldLabel(column, tx)}</span>
                      <input
                        value={row[column] ?? ""}
                        data-testid={`read-${index}-${column}`}
                        onChange={(e) => edit(index, column, e.target.value)}
                        className="mt-0.5 w-full min-w-0 rounded-lg border border-border bg-background px-2 py-1.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    </label>
                  ))}
                </div>
              </li>
            )
          })}
        </ul>

        {pages > 1 && (
          <div className="mt-3 flex items-center justify-between text-xs">
            <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)} className="rounded-full border border-border px-3 py-1.5 font-semibold disabled:opacity-40">{tx("Précédent", "Previous")}</button>
            <span className="text-muted-foreground">{tx(`Page ${page + 1} sur ${pages}`, `Page ${page + 1} of ${pages}`)}</span>
            <button type="button" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} className="rounded-full border border-border px-3 py-1.5 font-semibold disabled:opacity-40">{tx("Suivant", "Next")}</button>
          </div>
        )}

        <div className="mt-5 flex items-center justify-end gap-2">
          <button type="button" onClick={() => setUploadPanel({ open: false })} className="rounded-full border border-border px-4 py-2 text-sm font-semibold hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {tx("Annuler", "Cancel")}
          </button>
          <button
            type="button"
            data-testid="read-confirm"
            disabled={busy}
            onClick={() => {
              setBusy(true)
              void confirm(rows)
            }}
            className="rounded-full bg-brand px-5 py-2 text-sm font-semibold text-[#141414] hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {tx("C'est bon, importer", "Looks right, import")}
          </button>
        </div>
      </div>
    </div>
  )
}
