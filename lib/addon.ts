import { useSyncExternalStore } from "react"

import { isTestLink } from "@/lib/order-example"
import { helperIsThere } from "@/lib/order-file"

/* The Chrome add-on (chrome-helper/) for people who do not have it yet (F-ADDON). They install it from the Chrome Web
 * Store: nobody but us loads a folder by hand. */

/** Its page in the store, from NEXT_PUBLIC_ADDON_URL on Vercel. Null until it is published: then nothing is offered. */
export function addonUrl(set = process.env.NEXT_PUBLIC_ADDON_URL): string | null {
  const url = URL.canParse(set?.trim() ?? "") ? new URL(set!.trim()) : null
  return url?.protocol === "https:" && url.hostname === "chromewebstore.google.com" ? url.href : null
}

/** Chrome on a computer, or a browser made from it (Edge, Opera). A phone cannot have it. */
export const canHaveAddon = (browser: string) => /Chrome\/\d/.test(browser) && !/Mobile|Android/.test(browser)

/** The one test address the add-on hears (chrome-helper/manifest.json). Vercel gives every build other addresses too. */
export const TEST_HOME = "sentria-dashboard-git-newfeat-sentria.vercel.app"
/** A test link the add-on is deaf to: installed or not, it cannot answer there. */
export const isDeafAddress = (host: string) => host !== TEST_HOME && host !== "localhost" && isTestLink(host)

function watchPage(changed: () => void) {
  const watch = new MutationObserver(changed)
  watch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-sentria-cart"] })
  return () => watch.disconnect()
}

/** Whether the add-on is there. It follows an install made while this page is open. */
export const useAddonThere = () => useSyncExternalStore(watchPage, helperIsThere, () => true)
