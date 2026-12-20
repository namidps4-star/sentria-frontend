"use client"

import { useState } from "react"

import { confirmColumns, errorText, type Connection } from "@/lib/connections"
import { useTx } from "@/lib/i18n"
import { fieldLabel } from "@/lib/upload-fields"
import { cn } from "@/lib/utils"

import type { ConnectSite } from "./connect-panel"

const NONE = ""

/** "Check the columns": which column of the software's file is which field. Names only, no values.
 *  Opens for a connection that was held: a column went missing, or SentrIA was not sure. */
export function ConnectColumns({ site, connection, onClose, onDone }: { site: ConnectSite; connection: Connection; onClose: () => void; onDone: () => void }) {
  const tx = useTx()
  const { proposal, columns, slots, changed } = connection.match
  const required = new Set(connection.match.required)
  const fields = (proposal ?? []).map((r) => r.slot)
  const rows = fields.length ? fields : Object.keys(slots)
  const start: Record<string, string> = {}

  for (const slot of rows) {
    const guess = proposal?.find((r) => r.slot === slot)
    start[slot] = guess?.status === "matched" || guess?.status === "check" ? (guess.column ?? NONE) : (slots[slot] && columns.includes(slots[slot]) ? slots[slot] : NONE)
  }

  const [choice, setChoice] = useState<Record<string, string>>(start)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")

  const picked = Object.values(choice).filter(Boolean)
  const duplicate = new Set(picked).size !== picked.length
  const missing = rows.filter((s) => required.has(s) && !choice[s])
  const sure = (slot: string) => proposal?.find((r) => r.slot === slot)?.status === "matched" && choice[slot] === proposal?.find((r) => r.slot === slot)?.column

  async function confirm() {
    setBusy(true)
    setProblem("")
    const done = await confirmColumns(connection.id, Object.fromEntries(Object.entries(choice).filter(([, v]) => v)), tx("fr", "en") as "fr" | "en")
    setBusy(false)

    if (done.ok) onDone()
    else setProblem(errorText(done.code, tx))
  }

  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-black/50 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label={tx("Vérifier les colonnes", "Check the columns")} data-testid="connect-columns">
      <div className="squircle max-h-[calc(100dvh-2rem)] w-full max-w-xl overflow-y-auto rounded-[34px] border border-border bg-card p-6 text-card-foreground shadow-2xl">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{site.name}</p>
        <h3 className="font-heading text-xl font-bold tracking-tight">{tx("Vérifier les colonnes", "Check the columns")}</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {changed.length
            ? tx(`Une colonne lue jusqu'ici n'est plus dans le fichier : ${changed.join(", ")}. Dites quelle colonne la remplace. Vos chiffres ne sont pas mis à jour tant que ce n'est pas fait.`, `A column that was being read is gone from the file: ${changed.join(", ")}. Say which column replaces it. Your figures are not updated until then.`)
            : tx("SentrIA n'est pas sûr de toutes les colonnes. Choisissez la bonne pour chaque champ. Seuls les noms de colonnes sont gardés, jamais vos chiffres.", "SentrIA is not sure about every column. Pick the right one for each field. Only column names are kept, never your figures.")}
        </p>

        <ul className="mt-4 space-y-2" data-testid="columns-rows">
          {rows.map((slot) => (
            <li key={slot} className="flex items-center justify-between gap-3 rounded-2xl bg-muted px-4 py-2.5">
              <label htmlFor={`col-${slot}`} className="min-w-0 text-sm font-semibold">
                {fieldLabel(slot, tx)}
                {required.has(slot) && <span className="font-normal text-muted-foreground"> · {tx("obligatoire", "required")}</span>}
              </label>
              <div className="flex items-center gap-2">
                {sure(slot) && <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-[#141414]">{tx("Reconnu", "Matched")}</span>}
                <select
                  id={`col-${slot}`}
                  data-testid={`col-${slot}`}
                  value={choice[slot] ?? NONE}
                  onChange={(e) => setChoice({ ...choice, [slot]: e.target.value })}
                  className={cn("max-w-[11rem] rounded-xl border bg-background px-2.5 py-1.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", required.has(slot) && !choice[slot] ? "border-destructive" : "border-border")}
                >
                  <option value={NONE}>{tx("Aucune", "None")}</option>
                  {columns.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </li>
          ))}
        </ul>

        {duplicate && <p role="alert" className="mt-3 text-xs font-medium text-destructive">{tx("Une colonne ne peut servir qu'à un seul champ.", "One column can only serve one field.")}</p>}
        {problem && <p role="alert" className="mt-3 text-xs font-medium text-destructive">{problem}</p>}

        <div className="mt-5 flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-full border border-border px-4 py-2 text-sm font-semibold hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{tx("Plus tard", "Later")}</button>
          <button type="button" data-testid="columns-confirm" disabled={busy || duplicate || missing.length > 0} onClick={() => void confirm()} className="rounded-full bg-brand px-5 py-2 text-sm font-semibold text-[#141414] hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {tx("Confirmer", "Confirm")}
          </button>
        </div>
        <p className="mt-3 text-[11px] text-muted-foreground">{tx("Le prochain envoi sera lu avec ce choix.", "The next send will be read with this choice.")}</p>
      </div>
    </div>
  )
}
