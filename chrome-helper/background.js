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
        // The newest one: another page of that site may be open too.
        if (tabs.length) await chrome.tabs.reload(Math.max(...tabs.map((tab) => tab.id)))
      }
      return answer(true)
    }
    if (message.type === "order") await chrome.tabs.create({ url: `allow.html?site=${encodeURIComponent(message.site)}` })
    answer(false)
  })()
  return true
})

// Chrome forgets the registered sites when the helper is updated.
async function watchAgain() {
  const { sites = [] } = await chrome.storage.local.get("sites")
  for (const site of sites) if (await allowed(site)) await watch(site)
}

// Chrome puts scripts in new pages only. A SentrIA page that is already open hears the helper from now on, with no reload.
async function hearOpenPages() {
  const tabs = await chrome.tabs.query({ url: chrome.runtime.getManifest().content_scripts[0].matches, discarded: false })
  // A page that closes meanwhile is no problem of the others.
  await Promise.allSettled(tabs.map((tab) => chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["from-sentria.js"] })))
}
chrome.runtime.onInstalled.addListener(() => {
  void watchAgain()
  void hearOpenPages()
})
