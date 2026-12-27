import { useSyncExternalStore } from "react"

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

function watchPage(changed: () => void) {
  const watch = new MutationObserver(changed)
  watch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-sentria-cart"] })
  return () => watch.disconnect()
}

/** Whether the add-on is there. It follows an install made while this page is open. */
export const useAddonThere = () => useSyncExternalStore(watchPage, helperIsThere, () => true)
