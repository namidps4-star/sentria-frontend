// On SentrIA's page: takes the order the page hands over when "Order" is tapped, and keeps it for the wholesaler's page.
// Only the order file and the names without a code are kept: no login, no price, nothing about the person.
document.documentElement.dataset.sentriaCart = "1"

const HEAD = "Code Article;Code CIP;Nom;Quantité"
const ROW = /^;\d{7};[^;"\r\n\u0100-\uffff]{0,120};[1-9]\d{0,4}$/

/** The file must be exactly what SentrIA writes: a 7-digit code, a name, a whole number of boxes. */
function readOrder(data) {
  if (data?.type !== "sentria-cart" || data.page !== "https://www.ubphar.com/recherche/") return null
  if (typeof data.text !== "string" || typeof data.name !== "string" || !/^[a-z0-9-]{1,60}\.csv$/.test(data.name)) return null
  const lines = data.text.split("\r\n")
  const rows = lines.slice(1, -1)
  if (lines[0] !== HEAD || lines.at(-1) !== "" || rows.length < 1 || rows.length > 200 || !rows.every((row) => ROW.test(row))) return null
  const missing = Array.isArray(data.missing) ? data.missing.filter((name) => typeof name === "string").slice(0, 200).map((name) => name.slice(0, 200)) : []
  return { name: data.name, text: data.text, count: rows.length, missing, lang: data.lang === "en" ? "en" : "fr", at: Date.now() }
}

window.addEventListener("message", (event) => {
  if (event.source !== window || event.origin !== window.location.origin) return
  const order = readOrder(event.data)
  if (order) chrome.storage.local.set({ order, sent: null })
})
