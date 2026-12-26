// A wholesaler's site is reached only once the person allowed it, one site at a time (allow.html).
const KNOWN = ["ubphar.com"] // Has its own script, in the manifest.
const patterns = (site) => [`https://*.${site}/*`]

async function watch(site) {
  const id = `site-${site}`
  const there = await chrome.scripting.getRegisteredContentScripts({ ids: [id] })
  if (there.length) return false
  await chrome.scripting.registerContentScripts([{ id, matches: patterns(site), js: ["note.js", "to-site.js"], runAt: "document_idle" }])
  return true
}
const allowed = (site) => chrome.permissions.contains({ origins: patterns(site) })

chrome.runtime.onMessage.addListener((message, sender, answer) => {
  if (sender.id !== chrome.runtime.id || !["order", "allowed"].includes(message?.type) || typeof message.site !== "string") return
  void (async () => {
    if (KNOWN.includes(message.site)) return answer(true)
    if (await allowed(message.site)) {
      const { sites = [] } = await chrome.storage.local.get("sites")
      if (!sites.includes(message.site)) await chrome.storage.local.set({ sites: [...sites, message.site] })
      // Newly watched: the page that "Order" just opened may have loaded without the helper.
      if ((await watch(message.site)) && message.type === "order") {
        const tabs = await chrome.tabs.query({ url: patterns(message.site) })
        if (tabs.length) await chrome.tabs.reload(tabs.at(-1).id)
      }
      return answer(true)
    }
    if (message.type === "order") await chrome.tabs.create({ url: `allow.html?site=${encodeURIComponent(message.site)}` })
    answer(false)
  })()
  return true
})

// Chrome forgets the registered sites when the helper is updated.
chrome.runtime.onInstalled.addListener(async () => {
  const { sites = [] } = await chrome.storage.local.get("sites")
  for (const site of sites) if (await allowed(site)) await watch(site)
})
