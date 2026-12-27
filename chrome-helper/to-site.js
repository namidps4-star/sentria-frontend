// On the site of any wholesaler the person allowed. The first time, the person presses the site's own button for an order
// file: the file goes in there, and the place is remembered. After that it goes in by itself. It presses no button of the
// site, so it never confirms or sends an order, and it never reads the login: it only sees that one is asked.
// The address in SentrIA may be the parent of this one (login.site.com): the longest that has something kept.
const names = location.hostname.split(".").map((_, i, all) => all.slice(i).join(".")).slice(0, -1)
let site = names[0]
const here = () => location.pathname + location.search + location.hash
const fields = () => [...document.querySelectorAll('input[type="file"]')]
const asksLogin = () => [...document.querySelectorAll('input[type="password"]')].some((field) => field.checkVisibility())

const placeOf = (input) => ({ url: location.origin + here(), path: location.pathname, id: input.id, name: input.name, at: fields().indexOf(input) })
const find = (place) =>
  place.id ? fields().find((f) => f.id === place.id) : place.name ? fields().find((f) => f.name === place.name) : fields()[place.at]

function done(sent) {
  const tx = words(sent)
  const left = sent.missing.length ? tx(`\nSans code, à ajouter par leur nom : ${sent.missing.join(", ")}`, `\nNo code, add them by name: ${sent.missing.join(", ")}`) : ""
  say(tx(`Le site a reçu le fichier de commande : ${sent.count} produit${sent.count > 1 ? "s" : ""}. S'il montre un bouton pour le charger, appuyez dessus. Vérifiez la liste, puis envoyez la commande vous-même.${left}`, `The site has the order file: ${sent.count} product${sent.count === 1 ? "" : "s"}. If it shows a button to load it, press it. Check the list, then send the order yourself.${left}`), [
    ["OK", () => void keep(site, { sent: null })],
    [tx("Ce n'est pas le bon endroit", "This is the wrong place"), async () => {
      await keep(site, { sent: null, place: null, order: { ...sent.order, at: Date.now() } })
      void start()
    }],
  ])
}

let loading = false
async function load(input, order) {
  if (loading) return
  loading = true
  const place = input.isConnected ? placeOf(input) : null
  const sent = { count: order.count, missing: order.missing, lang: order.lang, at: Date.now(), order }
  // Forgotten first: a page that loads again must not order twice.
  await keep(site, { order: null, sent, ...(place ? { place } : {}) })
  put(input, order)
  loading = false
  done(sent)
}

/** Waits for the person to press the site's own button. Its file window does not open: the order goes in instead. */
let asked = null
function ask(order) {
  const tx = words(order)
  asked = order
  say(tx("Allez à la page où l'on charge un fichier de commande et appuyez sur son bouton. SentrIA y met votre commande et retient l'endroit.", "Go to the page that takes an order file, and press its button. SentrIA puts your order in and remembers the place."), [
    [tx("Enregistrer le fichier", "Save the file"), () => {
      const link = document.createElement("a")
      link.href = URL.createObjectURL(fileOf(order))
      link.download = order.name
      link.click()
      URL.revokeObjectURL(link.href)
    }, true],
    [tx("Pas maintenant", "Not now"), () => { asked = null; void keep(site, { order: null }) }],
  ], true)
}
window.addEventListener("click", (event) => {
  const input = event.composedPath()[0]
  if (!asked || !(input instanceof HTMLInputElement) || input.type !== "file") return
  // A field for pictures is not the one for orders.
  if (input.accept && input.accept.split(",").every((kind) => kind.trim().startsWith("image/"))) return
  event.preventDefault()
  const order = asked
  asked = null
  void load(input, order)
}, true)

async function start() {
  let order, sent, place
  for (const name of names) {
    ;({ order, sent, place } = await kept(name))
    site = name
    if (order || sent) break
  }
  if (sent) {
    await keep(site, { sent: null })
    return done(sent)
  }
  if (!order) return

  if (asksLogin()) {
    say(words(order)("Connectez-vous : votre commande suivra.", "Sign in: your order follows."))
    // A site that signs in without a new page; any other starts this script again.
    if (!(await until(() => !asksLogin(), WAIT))) return
  }
  if (!place) return ask(order)
  if (location.pathname !== place.path || location.origin + here() !== place.url) {
    // Twice at most: a site that keeps sending elsewhere is not fought.
    if ((order.tries ?? 0) >= 2) return ask(order)
    order.tries = (order.tries ?? 0) + 1
    await keep(site, { order })
    location.assign(place.url)
    // Still here a moment later: only the end of the address changed, and no new page comes.
    await new Promise((next) => setTimeout(next, 1500))
  }
  const input = await until(() => find(place), 8000)
  if (input) return load(input, order)
  ask(order)
}

// SentrIA's own pages carry the mark of from-sentria.js: they are never a wholesaler's site.
if (document.documentElement.dataset.sentriaCart !== "1") void start()
