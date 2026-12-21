"use client"

import { useCallback, useEffect, useState } from "react"

import { ArrowUpRight, Check, Database, Mail, RefreshCw, X } from "@/lib/icons"
import {
  createConnection,
  errorText,
  CONNECTOR_DOWNLOAD_URL,
  FEED_URL,
  listConnections,
  type Connection,
  type ConnectionKind,
  type Secret,
} from "@/lib/connections"
import { useTx } from "@/lib/i18n"
import { cn } from "@/lib/utils"

import { ConnectionList } from "./connection-list"

export type ConnectSite = { id: string; name: string; sector: string; department: string }

const SOFTWARE = ["Meditect", "Odoo", "SAP"] as const

/** "Connect your software" (F-CONNECT): a site's own software sends its stock list by itself.
 *  Three ways in, one list of what is connected. The secret of a new connection is shown once. */
export function ConnectPanel({ site, onClose, onChanged }: { site: ConnectSite; onClose: () => void; onChanged?: () => void }) {
  const tx = useTx()
  const lang = tx("fr", "en") as "fr" | "en"
  const [tab, setTab] = useState<ConnectionKind>("email")
  const [software, setSoftware] = useState<string>("")
  const [senders, setSenders] = useState("")
  const [list, setList] = useState<Connection[]>([])
  const [mailOpen, setMailOpen] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [problem, setProblem] = useState("")
  const [secret, setSecret] = useState<{ kind: ConnectionKind; value: Secret } | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    const answer = await listConnections(site.id)

    if (answer.ok) {
      setList(answer.connections)
      setMailOpen(answer.mailOpen)
      setProblem("")
    } else {
      setProblem(errorText(answer.code, tx))
    }

    setLoaded(true)
  }, [site.id, tx])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  async function make() {
    setBusy(true)
    setProblem("")
    setSecret(null)

    const made = await createConnection({
      siteId: site.id,
      kind: tab,
      sector: site.sector,
      department: site.department,
      label: software,
      lang,
      senders: tab === "email" ? senders.split(/[\s,;]+/).filter(Boolean) : [],
    })

    setBusy(false)

    if (!made.ok) {
      setProblem(errorText(made.code, tx))
      return
    }

    setSecret({ kind: tab, value: made.secret })
    await load()
    onChanged?.()
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  const tabs: { kind: ConnectionKind; fr: string; en: string }[] = [
    { kind: "email", fr: "Email", en: "Email" },
    { kind: "api", fr: "API", en: "API" },
    { kind: "connector", fr: "Connecteur", en: "Connector" },
  ]

  const shown = secret && secret.kind === tab ? secret.value : null
  const emailBlocked = tab === "email" && loaded && !mailOpen

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/40 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label={tx("Connecter votre logiciel", "Connect your software")} data-testid="connect-panel">
      <div className="squircle max-h-[calc(100dvh-2rem)] w-full max-w-xl overflow-y-auto rounded-[34px] border border-border bg-card p-6 text-card-foreground shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{site.name}</p>
            <h3 className="font-heading text-xl font-bold tracking-tight">{tx("Connecter votre logiciel", "Connect your software")}</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {tx(
                "Votre logiciel envoie sa liste de stock tout seul. Plus de fichier à envoyer à la main.",
                "Your software sends its stock list by itself. No more files to send by hand."
              )}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label={tx("Fermer", "Close")} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5">
          <p className="text-xs font-semibold text-muted-foreground">{tx("Votre logiciel", "Your software")}</p>
          <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={tx("Votre logiciel", "Your software")}>
            {["", ...SOFTWARE].map((name) => (
              <button
                key={name || "any"}
                type="button"
                aria-pressed={software === name}
                onClick={() => setSoftware(name)}
                className={cn("rounded-full border px-3.5 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", software === name ? "border-foreground bg-foreground text-background" : "border-border hover:bg-muted")}
              >
                {name || tx("Tout logiciel", "Any software")}
              </button>
            ))}
          </div>
        </div>

        <div role="tablist" aria-label={tx("Comment l'envoyer", "How it is sent")} className="mt-5 grid grid-cols-3 gap-1 rounded-full bg-muted p-1">
          {tabs.map((t) => (
            <button
              key={t.kind}
              role="tab"
              type="button"
              aria-selected={tab === t.kind}
              data-testid={`connect-tab-${t.kind}`}
              onClick={() => {
                setTab(t.kind)
                setCopied(false)
              }}
              className={cn("rounded-full px-3 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", tab === t.kind ? "bg-card shadow-sm" : "text-muted-foreground")}
            >
              {tx(t.fr, t.en)}
            </button>
          ))}
        </div>

        <div role="tabpanel" className="mt-4 space-y-3 text-sm">
          {tab === "email" && (
            <>
              <p>{tx("SentrIA vous donne une adresse privée. Faites envoyer la liste (Excel, CSV, PDF ou photo) à cette adresse, par votre logiciel ou par une personne.", "SentrIA gives you a private address. Have the list (Excel, CSV, PDF or photo) emailed to it, by your software or by a person.")}</p>
              <label className="block text-xs font-semibold text-muted-foreground">
                {tx("Expéditeurs autorisés (facultatif)", "Allowed senders (optional)")}
                <input value={senders} onChange={(e) => setSenders(e.target.value)} placeholder="stock@pharmacie.example" className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-normal text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
              </label>
              {emailBlocked && <p data-testid="mail-closed" className="rounded-2xl bg-muted px-4 py-3 text-xs text-muted-foreground">{tx("L'envoi par email n'est pas encore ouvert. Utilisez l'API ou le Connecteur.", "Sending by email is not open yet. Use the API or the Connector.")}</p>}
            </>
          )}
          {tab === "api" && (
            <>
              <p>{tx("Une clé que votre logiciel, ou la personne qui le gère, utilise pour envoyer le fichier.", "A key your software, or the person who runs it, uses to post the file.")}</p>
              <p className="rounded-2xl bg-muted px-4 py-3 text-xs break-all"><span className="text-muted-foreground">{tx("Adresse d'envoi", "Send to")}: </span><code data-testid="feed-url">{FEED_URL}</code></p>
            </>
          )}
          {tab === "connector" && (
            <>
              <p>{tx("Un petit programme sur l'ordinateur de la pharmacie. Il télécharge la liste tout seul. Le mot de passe du logiciel reste sur cet ordinateur et n'arrive jamais à SentrIA.", "A small program on the pharmacy computer. It downloads the list by itself. The software's password stays on that computer and never reaches SentrIA.")}</p>
              <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
                <li>{tx("Sur l'ordinateur Windows de la pharmacie, téléchargez le programme.", "On the pharmacy's Windows computer, download the program.")}</li>
                <li>{tx("Double-cliquez dessus. Si Windows prévient, choisissez « Informations complémentaires », puis « Exécuter quand même ».", "Double-click it. If Windows warns, choose \"More info\", then \"Run anyway\".")}</li>
                <li>{tx("Créez un code ci-dessous et saisissez-le dans la fenêtre.", "Make a code below and type it into the window.")}</li>
              </ol>
              <a
                data-testid="connector-download"
                href={CONNECTOR_DOWNLOAD_URL}
                className="flex w-full items-center justify-between rounded-full border border-border py-2 pl-5 pr-2 text-sm font-semibold hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {tx("Télécharger pour Windows", "Download for Windows")}
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-muted"><ArrowUpRight className="h-4 w-4" aria-hidden="true" /></span>
              </a>
            </>
          )}

          <button
            type="button"
            data-testid="connect-make"
            disabled={busy || emailBlocked}
            onClick={() => void make()}
            className="flex w-full items-center justify-between rounded-full bg-brand py-2 pl-5 pr-2 text-sm font-semibold text-[#141414] hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {tab === "email" ? tx("Créer mon adresse", "Make my address") : tab === "api" ? tx("Créer une clé", "Make a key") : tx("Créer un code d'appairage", "Make a pairing code")}
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--ink)] text-brand">{busy ? <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" /> : tab === "email" ? <Mail className="h-4 w-4" aria-hidden="true" /> : <Database className="h-4 w-4" aria-hidden="true" />}</span>
          </button>

          {problem && <p role="alert" data-testid="connect-problem" className="rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs font-medium text-destructive">{problem}</p>}

          {shown && (
            <div data-testid="connect-secret" className="rounded-2xl border border-border bg-background p-4">
              <p className="text-xs font-semibold text-muted-foreground">
                {shown.kind === "address" ? tx("Votre adresse", "Your address") : shown.kind === "key" ? tx("Votre clé", "Your key") : tx("Votre code, valable 30 minutes et une seule fois", "Your code, good for 30 minutes and one use")}
              </p>
              <p className="mt-1 break-all font-mono text-sm font-semibold" data-testid="connect-secret-value">{shown.value}</p>
              <div className="mt-3 flex items-center gap-3">
                <button type="button" onClick={() => void copy(shown.value)} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {copied && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  {copied ? tx("Copié", "Copied") : tx("Copier", "Copy")}
                </button>
                {shown.kind === "key" && <span className="text-xs text-muted-foreground">{tx("Affichée une seule fois. Gardez-la en lieu sûr.", "Shown once. Keep it somewhere safe.")}</span>}
                {shown.kind === "pair_code" && <span className="text-xs text-muted-foreground">{tx("Saisissez-le dans la fenêtre du programme SentrIA.", "Type it in the SentrIA program window.")}</span>}
              </div>
            </div>
          )}
        </div>

        <ConnectionList site={site} list={list} loaded={loaded} onChanged={() => { void load(); onChanged?.() }} />
      </div>
    </div>
  )
}
