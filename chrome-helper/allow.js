// Asked once for each wholesaler: may the helper put the order on this site? Chrome then asks too.
const at = (id) => document.getElementById(id)

async function start() {
  const site = new URLSearchParams(location.search).get("site")
  const { [`order:${site}`]: order } = await chrome.storage.local.get(`order:${site}`)
  if (!order) return window.close()
  const tx = (fr, en) => (order.lang === "en" ? en : fr)
  document.documentElement.lang = order.lang
  at("title").textContent = tx(`Mettre vos commandes sur ${site} ?`, `Put your orders on ${site}?`)
  at("what").textContent = tx("SentrIA y met le fichier de commande à votre place. C'est demandé une seule fois.", "SentrIA puts the order file there for you. This is asked only once.")
  at("not").textContent = tx("Elle ne lit pas votre mot de passe et n'envoie pas la commande. Chrome va vous demander de confirmer.", "It does not read your password and does not send the order. Chrome will ask you to confirm.")
  at("keeps").textContent = tx("Ce qu'elle garde", "What it keeps")
  at("keeps").href = `https://app.sentriahq.dev/addon?lang=${order.lang}`
  at("yes").textContent = tx("Autoriser ce site", "Allow this site")
  at("no").textContent = tx("Pas maintenant", "Not now")

  at("no").addEventListener("click", async () => {
    await chrome.storage.local.set({ [`order:${site}`]: null })
    window.close()
  })
  at("yes").addEventListener("click", async () => {
    // Must come first: Chrome only asks right after a click.
    const origins = [`https://*.${site}/*`]
    if (!(await chrome.permissions.request({ origins }))) return
    await chrome.runtime.sendMessage({ type: "allowed", site })
    // The site was opened by "Order", so it is the newest tab of that site: it goes on there.
    const tabs = await chrome.tabs.query({ url: origins })
    if (!tabs.length) return location.replace(order.page)
    const newest = Math.max(...tabs.map((tab) => tab.id))
    await chrome.tabs.update(newest, { active: true })
    await chrome.tabs.reload(newest)
    window.close()
  })
}

void start()
