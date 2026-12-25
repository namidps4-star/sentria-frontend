import { useState } from "react"

import { useTx } from "@/lib/i18n"
import { type Codes, giveToHelper, helperIsThere, saveFile, siteFile } from "@/lib/order-file"
import type { Basket } from "@/lib/order-check"

/** The order as the file this wholesaler's site takes, or null for a site whose file is not known. `send` goes with the click
 *  that opens the site: the Chrome helper loads the list when it is installed, else the file is saved to be chosen there. */
export function useSiteFile(site: string | null, basket: Basket, codes: Codes) {
  const lang = useTx()("fr", "en") as "fr" | "en"
  const [byHelper, setByHelper] = useState(false)
  const file = siteFile(site, basket, codes)
  if (!file) return null
  const send = () => {
    if (file.count === 0) return
    const helper = helperIsThere()
    setByHelper(helper)
    if (helper) giveToHelper(file, lang)
    else saveFile(file)
  }
  return { file, byHelper, send, save: () => saveFile(file) }
}

/** What to do on the site, once it is open. */
export function SiteFileSteps({ made }: { made: NonNullable<ReturnType<typeof useSiteFile>> }) {
  const tx = useTx()
  const { file, byHelper } = made
  return (
    <div data-testid="site-file" className="text-[15px] leading-6">
      {file.count > 0 && byHelper && <p>{tx("Sur le site, SentrIA charge la liste. Une croix rouge : le site n'en a pas. Appuyez sur « Ajouter au panier », puis envoyez la commande.", "On the site, SentrIA loads the list. A red cross: the site has none. Press “Ajouter au panier”, then send the order.")}</p>}
      {file.count > 0 && !byHelper && (
        <ol className="list-decimal space-y-1 pl-5">
          <li>{tx("Sur le site, appuyez sur « Télécharger une commande ».", "On the site, press “Télécharger une commande”.")}</li>
          <li className="break-words">{tx(`Choisissez le fichier ${file.name}.`, `Choose the file ${file.name}.`)}</li>
          <li>{tx("Regardez la liste. Une croix rouge : le site n'en a pas.", "Look at the list. A red cross: the site has none.")}</li>
          <li>{tx("Appuyez sur « Ajouter au panier », puis envoyez la commande.", "Press “Ajouter au panier”, then send the order.")}</li>
        </ol>
      )}
      {file.missing.length > 0 && (
        <p data-testid="site-file-missing" className={file.count > 0 ? "mt-3" : undefined}>
          <span className="font-semibold">{tx("Sans code, à chercher par leur nom sur le site :", "No code, look for them by name on the site:")}</span> {file.missing.join(", ")}
        </p>
      )}
    </div>
  )
}
