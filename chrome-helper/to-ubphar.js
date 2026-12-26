// On U.B.PHAR's site: gives the order file to the site's own "Télécharger une commande" form, which lists it
// with what the site has and has not. The person presses "Ajouter au panier" there. It never confirms or sends the order, and never reads the login. An order waits WAIT minutes for the person to sign in.
const SITE = "ubphar.com"
const PAGE = "/recherche/"
const signedIn = () => Boolean(document.querySelector('a[href*="/deconnexion/"]'))
const failed = (tx) => say(tx("La liste n'a pas pu être chargée. Dans SentrIA, téléchargez la liste, puis utilisez « Télécharger une commande » ici.", "The list could not be loaded. In SentrIA, download the list, then use “Télécharger une commande” here."), [["OK", () => {}]])

async function load(order, tx) {
  // Forgotten first: a page that loads again must not order twice.
  await keep(SITE, { order: null, sent: null })
  const input = await until(() => document.querySelector("#filesUpload"), 8000)
  if (!input) return failed(tx)
  say(tx("Votre liste se charge…", "Your list is loading…"))
  put(input, order)
  const send = await until(() => document.querySelector("#files #send"), 5000)
  if (!send) return failed(tx)
  await keep(SITE, { sent: { count: order.count, missing: order.missing, lang: order.lang, at: Date.now() } })
  send.click()
  // The site leaves this page once it has read the file. Still here: it did not.
  setTimeout(() => { void keep(SITE, { sent: null }); failed(tx) }, 30_000)
}

async function start() {
  const { order, sent } = await kept(SITE)

  if (sent && signedIn() && location.pathname !== PAGE) {
    await keep(SITE, { sent: null })
    const tx = words(sent)
    const left = sent.missing.length ? tx(`\nSans code, à chercher par leur nom : ${sent.missing.join(", ")}`, `\nNo code, look for them by name: ${sent.missing.join(", ")}`) : ""
    return say(tx(`${sent.count} produit${sent.count > 1 ? "s donnés" : " donné"} au site. Une croix rouge : le site n'en a pas. Appuyez sur « Ajouter au panier », puis envoyez la commande vous-même.${left}`, `${sent.count} product${sent.count === 1 ? "" : "s"} given to the site. A red cross: the site has none. Press “Ajouter au panier”, then send the order yourself.${left}`), [["OK", () => {}]])
  }
  if (!order) return
  const tx = words(order)
  if (!signedIn()) return say(tx("Connectez-vous : votre liste se chargera ensuite.", "Sign in: your list will then load."))
  if (location.pathname !== PAGE) return location.assign(PAGE)

  // The site draws the number of the cart a moment after the page.
  await new Promise((next) => setTimeout(next, 1500))
  const has = Number(document.querySelector(".item-count")?.textContent.trim() || 0)
  if (!has) return load(order, tx)
  say(tx("Il y a déjà des produits dans votre panier. Charger aussi la liste SentrIA ?", "There are already products in your cart. Load the SentrIA list too?"), [
    [tx("Oui, la charger", "Yes, load it"), () => void load(order, tx)],
    [tx("Non", "No"), () => void keep(SITE, { order: null })],
  ])
}

void start()
