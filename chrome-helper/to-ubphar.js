// On U.B.PHAR's site: gives the order file to the site's own "Télécharger une commande" form, which lists it
// with what the site has and has not. The person presses "Ajouter au panier" there. It never confirms or sends the order, and never reads the login. An order waits WAIT minutes for the person to sign in.
const PAGE = "/recherche/"
const WAIT = 10 * 60_000
const signedIn = () => Boolean(document.querySelector('a[href*="/deconnexion/"]'))
const fresh = (one) => one && Date.now() - one.at < WAIT

/** A note at the bottom of the page, in its own shadow so neither style touches the other. */
function say(text, buttons = []) {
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
    button:first-child { border-color: #c6f432; background: #c6f432; color: #111; } button:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }`
  const box = document.createElement("section")
  box.setAttribute("role", "status")
  const title = document.createElement("b")
  title.textContent = "SentrIA"
  const words = document.createElement("p")
  words.textContent = text
  box.append(title, words)
  if (buttons.length) {
    const row = document.createElement("div")
    for (const [label, run] of buttons) {
      const button = document.createElement("button")
      button.type = "button"
      button.textContent = label
      button.addEventListener("click", () => { host.remove(); run() })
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

const failed = (tx) => say(tx("La liste n'a pas pu être chargée. Dans SentrIA, téléchargez la liste, puis utilisez « Télécharger une commande » ici.", "The list could not be loaded. In SentrIA, download the list, then use “Télécharger une commande” here."), [["OK", () => {}]])

async function load(order, tx) {
  // Forgotten first: a page that loads again must not order twice.
  await chrome.storage.local.set({ order: null, sent: null })
  const input = await until(() => document.querySelector("#filesUpload"), 8000)
  if (!input) return failed(tx)
  say(tx("Votre liste se charge…", "Your list is loading…"))
  const file = new File([Uint8Array.from(order.text, (letter) => letter.charCodeAt(0))], order.name, { type: "text/csv" })
  const files = new DataTransfer()
  files.items.add(file)
  input.files = files.files
  input.dispatchEvent(new Event("change", { bubbles: true }))
  const send = await until(() => document.querySelector("#files #send"), 5000)
  if (!send) return failed(tx)
  await chrome.storage.local.set({ sent: { count: order.count, missing: order.missing, lang: order.lang, at: Date.now() } })
  send.click()
  // The site leaves this page once it has read the file. Still here: it did not.
  setTimeout(() => { void chrome.storage.local.set({ sent: null }); failed(tx) }, 30_000)
}

async function start() {
  const { order, sent } = await chrome.storage.local.get(["order", "sent"])
  const words = (one) => (fr, en) => (one.lang === "en" ? en : fr)

  if (fresh(sent) && signedIn() && location.pathname !== PAGE) {
    await chrome.storage.local.set({ sent: null })
    const tx = words(sent)
    const left = sent.missing.length ? tx(`\nSans code, à chercher par leur nom : ${sent.missing.join(", ")}`, `\nNo code, look for them by name: ${sent.missing.join(", ")}`) : ""
    return say(tx(`${sent.count} produit${sent.count > 1 ? "s donnés" : " donné"} au site. Une croix rouge : le site n'en a pas. Appuyez sur « Ajouter au panier », puis envoyez la commande vous-même.${left}`, `${sent.count} product${sent.count === 1 ? "" : "s"} given to the site. A red cross: the site has none. Press “Ajouter au panier”, then send the order yourself.${left}`), [["OK", () => {}]])
  }
  if (!fresh(order)) {
    if (order) await chrome.storage.local.set({ order: null })
    return
  }
  const tx = words(order)
  if (!signedIn()) return say(tx("Connectez-vous : votre liste se chargera ensuite.", "Sign in: your list will then load."))
  if (location.pathname !== PAGE) return location.assign(PAGE)

  // The site draws the number of the cart a moment after the page.
  await new Promise((next) => setTimeout(next, 1500))
  const has = Number(document.querySelector(".item-count")?.textContent.trim() || 0)
  if (!has) return load(order, tx)
  say(tx("Il y a déjà des produits dans votre panier. Charger aussi la liste SentrIA ?", "There are already products in your cart. Load the SentrIA list too?"), [
    [tx("Oui, la charger", "Yes, load it"), () => void load(order, tx)],
    [tx("Non", "No"), () => void chrome.storage.local.set({ order: null })],
  ])
}

void start()
