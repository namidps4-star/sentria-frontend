import { activeSiteId } from "@/lib/active-site"
import { API_BASE, apiFetch } from "@/lib/api"

/* A delivery scanned with a phone (PH-SCAN). The computer opens a scan and shows a square code; the phone that reads it
 * needs no account, only the key in that code. The key sits after the # of the address, a part a browser never sends,
 * and goes to the API in a header, so no log and no referrer holds it. */

export type Line = { line_key: string; code: string; product: string | null; batch: string | null; expiry: string | null; quantity: number }
export type Status = "waiting" | "scanning" | "closed" | "expired"
export type Scan = { id: string; status: Status; created_at: string; lines: Line[] }
export type Recent = { id: string; status: Status; created_at: string; lines: number; boxes: number }

export type Answer<T> = { ok: true; body: T } | { ok: false; code: string; body?: Record<string, unknown> }

export async function read<T>(call: Promise<Response>): Promise<Answer<T>> {
  try {
    const res = await call
    const body = await res.json().catch(() => null)
    return res.ok && body ? { ok: true, body: body as T } : { ok: false, code: String(body?.error_code ?? "failed"), body: body ?? undefined }
  } catch {
    return { ok: false, code: "network" }
  }
}

/* ---- the computer: signed in ---- */

export const at = (path: string) => {
  const site = activeSiteId()
  return `${API_BASE}${path}${site ? `?site_id=${encodeURIComponent(site)}` : ""}`
}
export const post = (body: object): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })

export function openScan(lang: "fr" | "en") {
  const site = activeSiteId()
  return read<{ id: string; token: string }>(apiFetch(`${API_BASE}/scans`, post({ lang, ...(site ? { site_id: site } : {}) })))
}

export const watchScan = (id: string) => read<Scan>(apiFetch(at(`/scans/${encodeURIComponent(id)}`)))
export const closeScan = (id: string) => read<Scan>(apiFetch(at(`/scans/${encodeURIComponent(id)}/close`), post({})))

/** This site's scans of the last days. "off" while the server has no scan yet; "plan" when the plan does not have it. */
export async function recentScans(): Promise<Recent[] | "off" | "plan"> {
  const answer = await read<{ persisted?: unknown; scans?: unknown }>(apiFetch(at("/scans")))
  if (!answer.ok) return answer.code === "plan_required" ? "plan" : "off"
  return answer.body.persisted === true && Array.isArray(answer.body.scans) ? (answer.body.scans as Recent[]) : "off"
}

/** The address in the square code. */
export const scanUrl = (token: string) => `${window.location.origin}/scan#${token}`

export const nameOf = (line: Pick<Line, "product" | "code">) => line.product ?? `Code ${line.code}`

/** The scan as the file the receiving check reads. */
export function scanFile(scan: Scan): File {
  const cell = (v: string | number | null) => `"${String(v ?? "").replace(/"/g, '""')}"`
  const rows = scan.lines.map((l) => [nameOf(l), l.batch, l.expiry, l.quantity].map(cell).join(","))

  return new File([`product_name,batch_number,expiry_date,quantity\r\n${rows.join("\r\n")}\r\n`], `scan-${scan.created_at.slice(0, 10)}.csv`, { type: "text/csv" })
}

/* ---- the phone: the key is the whole credential, so no session is sent ---- */

const phone = <T>(token: string, path: string, init: RequestInit = {}) =>
  read<T>(fetch(`${API_BASE}${path}`, { ...init, headers: { ...init.headers, "X-Scan-Token": token } }))

export const joinScan = (token: string) => phone<{ lang: "fr" | "en"; lines: Line[] }>(token, "/scan/join", { method: "POST" })
export const finishScan = (token: string) => phone<{ status: string }>(token, "/scan/finish", { method: "POST" })
export const sendName = (token: string, code: string, product: string) => phone<{ product: string }>(token, "/scan/name", post({ code, product }))

export async function productOf(token: string, code: string): Promise<string | null | "unknown"> {
  const answer = await phone<{ products: string[] }>(token, `/scan/products?code=${encodeURIComponent(code)}`)
  return answer.ok ? (answer.body.products[0] ?? "unknown") : null
}

export async function findProducts(token: string, typed: string): Promise<string[]> {
  const answer = await phone<{ products: string[] }>(token, `/scan/products?q=${encodeURIComponent(typed)}`)
  return answer.ok ? answer.body.products : []
}

/** What a photo of a box says: a proposal, the person checks it. `printed` is the date as it stands on the box, `names`
 * the products of the stock list closest to the printed name. */
export type Read = { name: string | null; batch: string | null; expiry: string | null; printed: string | null; names: string[] }

export async function readBoxPhoto(token: string, photo: Blob): Promise<Answer<Read>> {
  const form = new FormData()
  form.append("file", photo, "box.jpg")

  const answer = await phone<Partial<Read>>(token, "/scan/read", { method: "POST", body: form, signal: AbortSignal.timeout(30_000) })
  if (!answer.ok) return answer

  const text = (v: unknown) => (typeof v === "string" && v ? v : null)
  const { name, batch, expiry, printed, names } = answer.body
  const read: Read = {
    name: text(name), batch: text(batch), printed: text(printed), expiry: /^\d{4}-\d{2}-\d{2}$/.test(text(expiry) ?? "") ? text(expiry) : null,
    names: Array.isArray(names) ? names.filter((n): n is string => typeof n === "string") : [],
  }
  return read.name || read.batch || read.printed ? { ok: true, body: read } : { ok: false, code: "photo_unread" }
}

/** A line on the phone. `sent` false until the server has it as it is now; `naming` true until the name is kept there.
 * `mine` false for a line another phone added: shown, never changed from here. quantity 0 is a line to take away. */
export type PhoneLine = Line & { sent: boolean; naming?: boolean; mine: boolean }

const KEY = "sentria_scan"

/** What this phone holds for this scan. Kept in the browser so a refresh or a dead network loses nothing. */
export function readPhone(token: string): PhoneLine[] {
  try {
    const kept = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as { token?: unknown; lines?: unknown } | null
    return kept?.token === token && Array.isArray(kept.lines) ? (kept.lines as PhoneLine[]) : []
  } catch {
    return []
  }
}

export function writePhone(token: string, lines: PhoneLine[] | null): void {
  try {
    if (lines) window.localStorage.setItem(KEY, JSON.stringify({ token, lines }))
    else window.localStorage.removeItem(KEY)
  } catch {
    /* A full or blocked store: the lines still go to the server. */
  }
}

/** This phone's lines, then what the server has that this phone does not. */
export function mergeLines(mine: PhoneLine[], server: Line[]): PhoneLine[] {
  const known = new Set(mine.map((l) => l.line_key))
  return [...mine, ...server.filter((l) => !known.has(l.line_key)).map((l) => ({ ...l, sent: true, mine: false }))]
}

export const newKey = () => `l-${Date.now().toString(36)}-${Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, "0")).join("")}`

const same = (a: PhoneLine, b: PhoneLine) => a.quantity === b.quantity && a.batch === b.batch && a.expiry === b.expiry

/** Send what the server does not have. Returns the update to apply to the lines as they are when it ends (a box may have
 * been added meanwhile), or the code of a refusal. */
export async function sendLines(token: string, lines: PhoneLine[]): Promise<{ ok: true; apply: (now: PhoneLine[]) => PhoneLine[] } | { ok: false; code: string }> {
  const waiting = lines.filter((l) => l.mine && !l.sent).slice(0, 100)
  let names: Record<string, string> = {}

  if (waiting.length) {
    const body = waiting.map(({ line_key, code, batch, expiry, quantity }) => ({ line_key, code, batch, expiry, quantity }))
    const answer = await phone<{ products: Record<string, string> }>(token, "/scan/lines", { ...post({ lines: body }), method: "PUT" })
    if (!answer.ok) return answer
    names = answer.body.products ?? {}
  }

  const named = new Map<string, string>()
  const away = new Set(waiting.map((l) => l.line_key))
  const toName = lines.filter((l) => l.naming && l.product && l.quantity > 0 && (l.sent || away.has(l.line_key)))

  for (const [code, product] of new Map(toName.map((l) => [l.code, l.product as string]))) {
    const answer = await sendName(token, code, product)
    if (!answer.ok && ["network", "rate_limited", "scans_unavailable"].includes(answer.code)) break
    named.set(code, product) // kept, or refused for good: not asked again
  }

  const sent = new Map(waiting.map((l) => [l.line_key, l]))

  return {
    ok: true,
    apply: (now) =>
      now.flatMap((l) => {
        const was = sent.get(l.line_key)
        const done = was ? same(was, l) : l.sent
        if (done && l.quantity === 0) return []
        return [{ ...l, sent: done, naming: l.naming && named.get(l.code) !== l.product, product: l.naming ? l.product : (names[l.code] ?? l.product) }]
      }),
  }
}
