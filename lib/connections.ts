/**
 * Connections: the ways a site's own software sends its stock list to SentrIA by itself.
 *
 * Three kinds: an email address, an API key, a Connector program on the pharmacy
 * computer. All reach the same door on the server (F-CONNECT). The secret of a new
 * connection is shown once: this module never stores it.
 *
 * Every call returns { ok: true, ... } or { ok: false, code }. A failure is never
 * read as "no connections".
 */
import { API_BASE, apiFetch } from "@/lib/api"
import type { Tx } from "@/lib/i18n"

export type ConnectionKind = "email" | "api" | "connector"
export type ConnectionStatus = "waiting" | "active" | "held"

export type ProposalRow = { slot: string; column: string | null; score: number; how: string; status: "matched" | "check" | "none" }

export type ConnectionMatch = {
  slots: Record<string, string>
  confirmed: boolean
  /** The file's own column names from the last file that needed a look. */
  columns: string[]
  proposal: ProposalRow[] | null
  /** The saved columns that are no longer in the file. */
  changed: string[]
  /** The fields that must have a column. */
  required: string[]
}

export type Schedule = { days: number[]; time: string; run_now?: string; /** The request that brought no list, and why. */ run_failed?: string; run_code?: string }

export type Connection = {
  id: string
  site_id: string
  kind: ConnectionKind
  label: string
  status: ConnectionStatus
  secret_prefix: string
  senders: string[]
  schedule: Partial<Schedule>
  computer_name: string
  last_received_at: string | null
  last_rows: number | null
  last_problem: string
  last_seen_at: string | null
  created_at: string
  pair_expires_at: string | null
  match: ConnectionMatch
}

/** What the server hands over once, when a connection is made. */
export type Secret = { kind: "address" | "key" | "pair_code"; value: string }

export type Fail = { ok: false; code: string }

/** A file that has not come for this long is late (the server mails the owner at the same point). */
export const LATE_HOURS = 36

const KINDS: ConnectionKind[] = ["email", "api", "connector"]

const text = (v: unknown) => (typeof v === "string" ? v : "")
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [])

export function parseConnection(row: unknown): Connection | null {
  if (!row || typeof row !== "object") return null

  const r = row as Record<string, unknown>
  const kind = KINDS.find((k) => k === r.kind)
  const status = r.status === "active" || r.status === "held" || r.status === "waiting" ? r.status : null

  if (!kind || !status || !text(r.id)) return null

  const m = (r.match && typeof r.match === "object" ? r.match : {}) as Record<string, unknown>
  const slots = m.slots && typeof m.slots === "object" ? Object.fromEntries(Object.entries(m.slots as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === "string")) : {}

  return {
    id: text(r.id),
    site_id: text(r.site_id),
    kind,
    label: text(r.label),
    status,
    secret_prefix: text(r.secret_prefix),
    senders: list(r.senders),
    schedule: r.schedule && typeof r.schedule === "object" ? (r.schedule as Partial<Schedule>) : {},
    computer_name: text(r.computer_name),
    last_received_at: text(r.last_received_at) || null,
    last_rows: typeof r.last_rows === "number" ? r.last_rows : null,
    last_problem: text(r.last_problem),
    last_seen_at: text(r.last_seen_at) || null,
    created_at: text(r.created_at),
    pair_expires_at: text(r.pair_expires_at) || null,
    match: {
      slots,
      confirmed: m.confirmed === true,
      columns: list(m.columns),
      proposal: Array.isArray(m.proposal) ? (m.proposal as ProposalRow[]) : null,
      changed: list(m.changed),
      required: list(m.required),
    },
  }
}

async function read(res: Response): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await res.json()
    return body && typeof body === "object" ? (body as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function failure(res: Response, body: Record<string, unknown> | null): Fail {
  return { ok: false, code: text(body?.error_code) || `http_${res.status}` }
}

export async function listConnections(siteId: string): Promise<{ ok: true; connections: Connection[]; mailOpen: boolean; persisted: boolean; /** The server's clock, in ms. */ now: number } | Fail> {
  try {
    const res = await apiFetch(`${API_BASE}/connections?site_id=${encodeURIComponent(siteId)}`)
    const body = await read(res)

    if (!res.ok || !body || body.success !== true || !Array.isArray(body.connections)) return failure(res, body)

    return {
      ok: true,
      connections: body.connections.map(parseConnection).filter((c): c is Connection => c !== null),
      mailOpen: body.mail_open === true,
      persisted: body.persisted !== false,
      now: Date.parse(text(body.now)) || Date.now(),
    }
  } catch {
    return { ok: false, code: "network" }
  }
}

export type NewConnection = {
  siteId: string
  kind: ConnectionKind
  sector: string
  department: string
  label: string
  lang: "fr" | "en"
  senders?: string[]
}

export async function createConnection(input: NewConnection): Promise<{ ok: true; connection: Connection; secret: Secret } | Fail> {
  try {
    const res = await apiFetch(`${API_BASE}/connections`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        site_id: input.siteId,
        kind: input.kind,
        sector: input.sector,
        business_type: input.department,
        label: input.label,
        lang: input.lang,
        senders: input.senders ?? [],
      }),
    })
    const body = await read(res)
    const connection = parseConnection(body?.connection)
    const value = text(body?.address) || text(body?.key) || text(body?.pair_code)

    if (!res.ok || body?.success !== true || !connection || !value) return failure(res, body)

    return { ok: true, connection, secret: { kind: body?.address ? "address" : body?.key ? "key" : "pair_code", value } }
  } catch {
    return { ok: false, code: "network" }
  }
}

async function simple(path: string, init: RequestInit): Promise<{ ok: true; body: Record<string, unknown> } | Fail> {
  try {
    const res = await apiFetch(`${API_BASE}${path}`, init)
    const body = await read(res)

    return res.ok && body?.success === true ? { ok: true, body } : failure(res, body)
  } catch {
    return { ok: false, code: "network" }
  }
}

const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })

export const removeConnection = (id: string) => simple(`/connections/${encodeURIComponent(id)}`, { method: "DELETE" })

export const changeConnection = (id: string, patch: { label?: string; senders?: string[]; schedule?: Partial<Schedule>; run_now?: boolean }) =>
  simple(`/connections/${encodeURIComponent(id)}`, json("PATCH", patch))

/** The owner's choice of which file column is which slot. Only columns of the last file are accepted. */
export const confirmColumns = (id: string, slots: Record<string, string>, lang: "fr" | "en") =>
  simple(`/connections/${encodeURIComponent(id)}/mapping`, json("POST", { slots, lang }))

export type ConnectionState = "waiting" | "active" | "late" | "held" | "problem"

/** What to tell the owner. "active" only when a file really came through (never claim a link that carried nothing). */
export function connectionState(c: Connection, now = Date.now()): ConnectionState {
  if (c.status === "held") return "held"
  if (c.last_problem && c.last_problem !== "late") return "problem"

  const seen = Date.parse(c.last_received_at ?? "")

  if (Number.isNaN(seen)) return "waiting"

  return c.last_problem === "late" || now - seen > LATE_HOURS * 3600_000 ? "late" : "active"
}

const PROBLEMS: Record<string, { fr: string; en: string }> = {
  upload_columns_missing: { fr: "Le fichier n'a pas les colonnes attendues.", en: "The file does not have the expected columns." },
  upload_empty: { fr: "Le fichier est vide.", en: "The file is empty." },
  upload_unreadable: { fr: "Le fichier est illisible.", en: "The file cannot be read." },
  upload_too_big: { fr: "Le fichier est trop gros.", en: "The file is too big." },
  mail_no_attachment: { fr: "L'email n'avait pas de pièce jointe lisible.", en: "The email had no readable attachment." },
  feed_columns_changed: { fr: "Une colonne lue jusqu'ici a disparu du fichier.", en: "A column that was being read is gone from the file." },
  feed_columns_held: { fr: "Des colonnes ne sont pas sûres, à confirmer.", en: "Some columns are not certain, please confirm." },
  connector_login_failed: { fr: "Le Connecteur n'a pas pu se connecter au logiciel.", en: "The Connector could not sign in to the software." },
  connector_export_failed: { fr: "Le Connecteur n'a pas pu télécharger la liste.", en: "The Connector could not download the list." },
  connector_show_again: { fr: "Le logiciel ou son mot de passe a changé. Ouvrez le Connecteur sur l'ordinateur de la pharmacie et cliquez sur « Montrer encore ».", en: "The software or its password changed. Open the Connector on the pharmacy computer and click “Show it again”." },
  connector_recipe_invalid: { fr: "Le Connecteur a perdu un de ses fichiers. Redémarrez l'ordinateur de la pharmacie, puis réessayez.", en: "The Connector lost one of its files. Restart the pharmacy computer, then try again." },
  connector_browser_missing: { fr: "Microsoft Edge est introuvable sur l'ordinateur de la pharmacie.", en: "Microsoft Edge was not found on the pharmacy computer." },
  connector_site_unreachable: { fr: "Le site du logiciel ne s'ouvre pas sur l'ordinateur de la pharmacie. Vérifiez internet là-bas.", en: "The software's website does not open on the pharmacy computer. Check the internet there." },
  connector_crashed: { fr: "Le Connecteur s'est arrêté sur une erreur. Redémarrez l'ordinateur de la pharmacie.", en: "The Connector stopped on an error. Restart the pharmacy computer." },
  connector_folder_missing: { fr: "Le dossier surveillé est introuvable.", en: "The watched folder cannot be found." },
  connector_nothing_new: { fr: "Il n'y a pas de nouvelle liste dans le dossier. Enregistrez-en une depuis votre logiciel.", en: "There is no new list in the folder. Save one from your software." },
  connector_wait: { fr: "Le fichier est encore en cours d'enregistrement. Il partira tout seul.", en: "The file is still being saved. It will be sent by itself." },
  connector_server_unreachable: { fr: "La liste n'a pas pu être envoyée à SentrIA. Réessayez.", en: "The list could not be sent to SentrIA. Try again." },
  plan_required: { fr: "Votre offre ne permet pas cet envoi.", en: "Your plan does not allow this send." },
}

export function problemText(code: string, tx: Tx): string {
  const known = PROBLEMS[code]

  return known ? tx(known.fr, known.en) : tx("Le dernier envoi n'a pas pu être utilisé.", "The last send could not be used.")
}

const ERRORS: Record<string, { fr: string; en: string }> = {
  connection_limit: { fr: "Trop de connexions sur ce site. Retirez-en une d'abord.", en: "Too many connections on this site. Remove one first." },
  email_unconfigured: { fr: "L'envoi par email n'est pas encore ouvert.", en: "Sending by email is not open yet." },
  department_required: { fr: "Choisissez d'abord un département pour ce site.", en: "Choose a department for this site first." },
  connections_unavailable: { fr: "Les connexions ne sont pas disponibles pour l'instant.", en: "Connections are not available right now." },
  mapping_invalid: { fr: "Cette correspondance n'est pas valable. Choisissez une colonne différente pour chaque champ.", en: "That match is not valid. Pick a different column for each field." },
  network: { fr: "SentrIA n'a pas répondu. Réessayez dans un instant.", en: "SentrIA did not answer. Try again in a moment." },
}

export function errorText(code: string, tx: Tx): string {
  const known = ERRORS[code]

  return known ? tx(known.fr, known.en) : tx("Cela n'a pas pu être fait. Réessayez.", "That could not be done. Try again.")
}

/** The address of the SentrIA door, for the API tab. Never hardcode it elsewhere. */
export const FEED_URL = `${API_BASE}/feed`

/** The Windows program for the Connector tab. A public release, so the link works for anyone and always gives the newest build. */
export const CONNECTOR_DOWNLOAD_URL = "https://github.com/namidps4-star/sentria-connector/releases/latest/download/SentriaConnector.exe"

/** "2 h ago", "3 days ago". For a connection's last file. */
export function ago(iso: string | null, tx: Tx, now = Date.now()): string {
  const at = Date.parse(iso ?? "")

  if (Number.isNaN(at)) return tx("jamais", "never")

  const hours = Math.max(0, Math.floor((now - at) / 3600_000))

  if (hours < 1) return tx("à l'instant", "just now")
  if (hours < 48) return tx(`il y a ${hours} h`, `${hours} h ago`)

  const days = Math.floor(hours / 24)

  return tx(`il y a ${days} jours`, `${days} days ago`)
}

/** Opens the Smart App Control page of Windows Security (address from Microsoft's own help page). Windows only. */
export const SMART_APP_CONTROL_URL = "windowsdefender://smartapp/"
