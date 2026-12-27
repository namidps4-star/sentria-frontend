import { useState } from "react"

import { addonUrl, canHaveAddon, useAddonThere } from "@/lib/addon"
import { useTx } from "@/lib/i18n"
import { ArrowUpRight, Check } from "@/lib/icons"
import { knownSite, type Target } from "@/lib/order-file"
import { cn } from "@/lib/utils"
import { BLACK, CHIP, FLAT_LINK } from "./cart-parts"

/** Over the carts, or in the black box of a pharmacy with one wholesaler (`box`), until the Chrome add-on is there: what it does, and the button to its page in the store. Shown only
 *  when it would help here: this browser can have it, and one of these wholesalers takes an order file on its site. */
export function AddonOffer({ places, box }: { places: Pick<Target, "site" | "file">[]; box?: boolean }) {
  const lang = useTx()("fr", "en")
  const tx = useTx()
  const there = useAddonThere()
  const [asked, setAsked] = useState(false)

  if (there) {
    return asked ? (
      <p role="status" data-testid="addon-installed" className={cn("flex items-start gap-2 text-[15px] font-semibold leading-6", box ? "mt-4" : "mb-8")}>
        <Check className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        {box ? tx("L'extension est installée. Ouvrez le site du grossiste.", "The extension is installed. Open the wholesaler's site.") : tx("L'extension est installée. Appuyez sur Commander.", "The extension is installed. Press Order.")}
      </p>
    ) : null
  }
  const url = canHaveAddon(navigator.userAgent) ? addonUrl() : null
  if (!url || !places.some((p) => p.site && (knownSite(p.site) || p.file))) return null

  return (
    <div data-testid="addon-offer" className={cn("flex flex-wrap items-center justify-between gap-x-8 gap-y-3", box ? "mt-5 border-t border-white/20 pt-4" : "mb-10 border-y border-border py-4")}>
      <p className="max-w-[62ch] text-[15px] leading-6">
        {tx("SentrIA peut mettre la commande sur le site du grossiste à votre place. Il faut installer une extension Chrome, une seule fois.", "SentrIA can put the order on the wholesaler's site for you. You install a Chrome extension, once.")}
      </p>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <a href={url} target="_blank" rel="noopener noreferrer" data-testid="addon-install" onClick={() => setAsked(true)} className={box ? "inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white px-4 text-[15px] font-bold text-[var(--ink)] hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]" : cn(CHIP, BLACK, "px-4 text-[15px]")}>
          {tx("Installer l'extension Chrome", "Install the Chrome extension")}
          <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </a>
        <a href={`/addon?lang=${lang}`} target="_blank" rel="noopener" data-testid="addon-keeps" className={FLAT_LINK}>{tx("Ce qu'elle garde", "What it keeps")}</a>
      </div>
    </div>
  )
}
