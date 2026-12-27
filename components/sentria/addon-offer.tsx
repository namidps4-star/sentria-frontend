import { useState } from "react"

import { addonUrl, canHaveAddon, isDeafAddress, TEST_HOME, useAddonThere } from "@/lib/addon"
import { useTx } from "@/lib/i18n"
import { ArrowUpRight, Check } from "@/lib/icons"
import { isTestLink } from "@/lib/order-example"
import { knownSite, type Target } from "@/lib/order-file"
import { cn } from "@/lib/utils"
import { BLACK, CHIP, FLAT_LINK } from "./cart-parts"

/** Over the carts, or in the black box of a pharmacy with one wholesaler (`box`), when one of these wholesalers takes an order
 *  file on its site: what "Order" will do in this browser. Without the Chrome add-on it saves a file, and that must be said
 *  before the site opens: over there nothing can say it. The button to the store shows where the add-on can be had. */
export function AddonOffer({ places, box }: { places: Pick<Target, "site" | "file">[]; box?: boolean }) {
  const lang = useTx()("fr", "en")
  const tx = useTx()
  const there = useAddonThere()
  const [asked, setAsked] = useState(false)
  const useful = places.some((p) => p.site && (knownSite(p.site) || p.file))
  const room = box ? "mt-5 border-t border-white/20 pt-4" : "mb-10 border-y border-border py-4"

  if (there) {
    // On a test link it is always said, to know that the folder was loaded.
    return useful && (asked || isTestLink(window.location.hostname)) ? (
      <p role="status" data-testid="addon-installed" className={cn("flex items-start gap-2 text-[15px] font-semibold leading-6", room)}>
        <Check className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        {box ? tx("L'extension est installée. Ouvrez le site du grossiste.", "The extension is installed. Open the wholesaler's site.") : tx("L'extension est installée. Appuyez sur Commander.", "The extension is installed. Press Order.")}
      </p>
    ) : null
  }
  if (!useful) return null
  const computer = canHaveAddon(navigator.userAgent)
  const url = computer ? addonUrl() : null
  if (computer && isDeafAddress(window.location.hostname)) {
    return (
      <p data-testid="addon-deaf" className={cn("text-[15px] leading-6", room)}>
        <strong className="block font-semibold">{tx("L'extension ne marche pas à cette adresse.", "The extension does not work at this address.")}</strong>
        <a href={`https://${TEST_HOME}/`} data-testid="addon-home" className="inline-flex min-h-11 items-center gap-1.5 font-semibold underline underline-offset-4">
          {tx("Ouvrir la bonne adresse", "Open the right address")}
          <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </a>
      </p>
    )
  }
  if (!url) {
    return (
      <p data-testid="addon-none" className={cn("text-[15px] leading-6", room)}>
        {computer && isTestLink(window.location.hostname) && <strong className="block font-semibold">{tx("L'extension SentrIA n'est pas dans ce navigateur.", "The SentrIA extension is not in this browser.")}</strong>}
        {!computer && <strong className="block font-semibold">{tx("Pour que le panier se remplisse seul, il faut Chrome sur un ordinateur.", "For the cart to fill by itself, use Chrome on a computer.")}</strong>}
        {tx("Ici, SentrIA enregistre un fichier de commande. Vous le chargez vous-même sur le site.", "Here SentrIA saves an order file. You load it on the site yourself.")}
      </p>
    )
  }

  return (
    <div data-testid="addon-offer" className={cn("flex flex-wrap items-center justify-between gap-x-8 gap-y-3", room)}>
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
