// Shared by the scripts that run on a wholesaler's site.
const WAIT = 30 * 60_000
/** What is kept for one wholesaler: the `order` that waits, what was `sent`, and the `place` its site takes a file.
 *  One slot each, so two orders at once do not mix. An order or its result that is too old counts as none. */
async function kept(site) {
  const all = await chrome.storage.local.get(["order", "sent", "place"].map((what) => `${what}:${site}`))
  const young = (one) => (one && Date.now() - one.at < WAIT ? one : null)
  return { order: young(all[`order:${site}`]), sent: young(all[`sent:${site}`]), place: all[`place:${site}`] ?? null }
}
const keep = (site, more) => chrome.storage.local.set(Object.fromEntries(Object.entries(more).map(([what, one]) => [`${what}:${site}`, one])))
const words = (one) => (fr, en) => (one.lang === "en" ? en : fr)

/** A note at the bottom of the page, in its own shadow so neither style touches the other. The first button is the green
 *  one, unless what to press is on the site itself (`plain`). */
function say(text, buttons = [], plain = false) {
  document.getElementById("sentria-note")?.remove()
  const host = document.createElement("div")
  host.id = "sentria-note"
  const root = host.attachShadow({ mode: "open" })
  const style = document.createElement("style")
  style.textContent = `
    section { position: fixed; left: 16px; right: 16px; bottom: 16px; z-index: 2147483000; max-width: 460px; margin: 0 auto; box-sizing: border-box; padding: 18px 20px; background: #111; color: #fff; font: 16px/1.45 system-ui, sans-serif; }
    p { margin: 0; white-space: pre-line; overflow-wrap: anywhere; } b { display: block; margin-bottom: 4px; font-size: 14px; color: #c6f432; }
    div { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
    button { min-height: 44px; padding: 0 16px; border: 1px solid #fff; background: #111; color: #fff; font: 600 15px system-ui, sans-serif; cursor: pointer; }
    .main button:first-child { border-color: #c6f432; background: #c6f432; color: #111; } button:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }`
  const box = document.createElement("section")
  box.setAttribute("role", "status")
  if (!plain) box.className = "main"
  const title = document.createElement("b")
  title.textContent = "SentrIA"
  const line = document.createElement("p")
  line.textContent = text
  box.append(title, line)
  if (buttons.length) {
    const row = document.createElement("div")
    for (const [label, run, stays] of buttons) {
      const button = document.createElement("button")
      button.type = "button"
      button.textContent = label
      button.addEventListener("click", () => { if (!stays) host.remove(); run() })
      row.append(button)
    }
    box.append(row)
  }
  root.append(style, box)
  document.body.append(host)
}

const until = async (find, ms) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((next) => setTimeout(next, 100))) {
    const found = find()
    if (found) return found
  }
  return null
}

/** The order as the file SentrIA made, in the letters that site reads. */
function fileOf(order) {
  const utf8 = order.letters === "utf8" || order.letters === "utf8-bom"
  const bytes = utf8 ? new TextEncoder().encode(order.letters === "utf8-bom" ? `\ufeff${order.text}` : order.text) : Uint8Array.from(order.text, (letter) => letter.charCodeAt(0))
  return new File([bytes], order.name, { type: order.name.endsWith(".txt") ? "text/plain" : "text/csv" })
}

/** Gives the file to a file field of the site, as if the person had chosen it. */
function put(input, order) {
  const files = new DataTransfer()
  files.items.add(fileOf(order))
  input.files = files.files
  for (const type of ["input", "change"]) input.dispatchEvent(new Event(type, { bubbles: true, composed: true }))
}
