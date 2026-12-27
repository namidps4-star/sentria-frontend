// On SentrIA's page: takes the order the page hands over when "Order" is tapped, and keeps it for the wholesaler's page.
// Only the order file and the names without a code are kept: no login, no price, nothing about the person.
document.documentElement.dataset.sentriaCart = "1"

const UBPHAR = "https://www.ubphar.com/recherche/"
const HEAD = "Code Article;Code CIP;Nom;Quantité"
const ROW = /^;\d{7};[^;"\r\n\u0100-\uffff]{0,120};[1-9]\d{0,4}$/

/** For U.B.PHAR the file must be exactly what SentrIA writes: a 7-digit code, a name, a whole number of boxes. */
function goodForUbphar(text, count) {
  const lines = text.split("\r\n")
  const rows = lines.slice(1, -1)
  return lines[0] === HEAD && lines.at(-1) === "" && rows.length === count && rows.every((row) => ROW.test(row))
}

function readOrder(data) {
  if (data?.type !== "sentria-cart" || typeof data.page !== "string" || typeof data.text !== "string" || typeof data.name !== "string") return null
  const page = URL.canParse(data.page) ? new URL(data.page) : null
  if (!page || page.protocol !== "https:" || !/^[a-z0-9.-]+\.[a-z0-9-]+$/.test(page.hostname) || /^[\d.]+$/.test(page.hostname)) return null
  if (!/^sentria-[a-z0-9-]{1,60}\.(csv|txt)$/.test(data.name) || !["ascii", "latin1", "utf8", "utf8-bom"].includes(data.letters)) return null
  const lines = data.text.split(/\r?\n/).filter(Boolean).length
  if (!Number.isInteger(data.count) || data.count < 1 || data.count > 200 || lines < data.count || lines > data.count + 1 || data.text.length > 100_000) return null
  const site = page.hostname.replace(/^www\./, "")
  if (site === "ubphar.com" && (page.href !== UBPHAR || !goodForUbphar(data.text, data.count))) return null
  const missing = Array.isArray(data.missing) ? data.missing.filter((name) => typeof name === "string").slice(0, 200).map((name) => name.slice(0, 200)) : []
  return { site, page: page.href, name: data.name, text: data.text, letters: data.letters, count: data.count, missing, lang: data.lang === "en" ? "en" : "fr", at: Date.now() }
}

async function hear(event) {
  // The helper was updated under this open page: the new one hears it (background.js), and this one must not answer too.
  if (!chrome.runtime?.id) return window.removeEventListener("message", hear)
  if (event.source !== window || event.origin !== window.location.origin) return
  const order = readOrder(event.data)
  if (!order) return
  await chrome.storage.local.set({ [`order:${order.site}`]: order, [`sent:${order.site}`]: null })
  // The first time at a wholesaler, this opens the page that asks if its site may be reached.
  await chrome.runtime.sendMessage({ type: "order", site: order.site })
}

/** An order is of no use after 30 minutes (note.js): it is erased the next time SentrIA opens. */
async function eraseOld() {
  const all = await chrome.storage.local.get(null)
  const old = Object.keys(all).filter((key) => /^(order|sent):/.test(key) && !(Date.now() - all[key]?.at < 30 * 60_000))
  if (old.length) await chrome.storage.local.remove(old)
}

// Chrome and background.js may both start this on a page that opens while the helper is installed.
if (!globalThis.sentriaHears) {
  globalThis.sentriaHears = true
  window.addEventListener("message", hear)
  void eraseOld()
}
