"use client"

import { useEffect, useRef, useState } from "react"

import { ArrowUpRight, ChevronRight } from "@/lib/icons"
import { SMART_APP_CONTROL_URL } from "@/lib/connections"
import { useTx } from "@/lib/i18n"

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"

/** "Windows blocks it?" (F-CONNECT): what to do when Windows stops the Connector, which is not signed yet.
 *  Turning Smart App Control off lowers the protection of the whole computer, so the warning comes before the steps. */
export function ConnectorBlocked() {
  const tx = useTx()
  const [seen, setSeen] = useState<"" | "blue" | "smart">("")
  const heading = useRef<HTMLParagraphElement>(null)
  const moved = useRef(false)

  // The pressed button is gone after a choice: move the focus to the new heading, never on first show.
  useEffect(() => {
    if (moved.current) heading.current?.focus()
  }, [seen])

  function go(next: typeof seen) {
    moved.current = true
    setSeen(next)
  }

  const smartName = tx("Contrôle intelligent des applications", "Smart App Control")
  const title = seen === "blue" ? tx("Écran bleu", "Blue screen") : seen === "smart" ? smartName : tx("Windows le bloque ?", "Windows blocks it?")

  return (
    <div data-testid="connector-blocked" className="pt-2">
      <p ref={heading} tabIndex={-1} className="font-semibold text-foreground focus:outline-none">{title}</p>

      {seen === "" && (
        <>
          <p className="text-muted-foreground">{tx("Que voyez-vous ?", "What do you see?")}</p>
          <div className="mt-2 divide-y divide-border border-y border-border">
            {([["blue", tx("Un écran bleu", "A blue screen")], ["smart", smartName]] as const).map(([key, label]) => (
              <button key={key} type="button" data-testid={`blocked-${key}`} onClick={() => go(key)} className={`flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left font-semibold ${FOCUS}`}>
                {label}
                <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            ))}
          </div>
        </>
      )}

      {seen === "blue" && (
        <ol data-testid="blocked-blue-steps" className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">
          <li>{tx("Cliquez sur «\u00a0Informations complémentaires\u00a0».", "Press \"More info\".")}</li>
          <li>{tx("Cliquez sur «\u00a0Exécuter quand même\u00a0».", "Press \"Run anyway\".")}</li>
        </ol>
      )}

      {seen === "smart" && (
        <div data-testid="blocked-smart-steps" className="mt-2 space-y-3">
          <p data-testid="blocked-warning" className="rounded-2xl bg-[var(--tag-warning-bg)] px-4 py-3 text-[var(--tag-warning-fg)]">
            <strong className="block">{tx("À lire d'abord", "Read this first")}</strong>
            {tx(
              "Ceci désactive une protection de tout l'ordinateur. Sur certains ordinateurs, il faut réinitialiser Windows pour la remettre. Si vous avez un autre ordinateur avec votre logiciel, utilisez-le.",
              "This turns off a protection for the whole computer. On some computers you can only turn it on again by resetting Windows. If you have another computer with your software, use that one.",
            )}
          </p>
          <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
            <li>{tx("Cliquez sur le bouton ci-dessous. Windows ouvre la bonne page.", "Press the button below. Windows opens the right page.")}</li>
            <li>{tx("Choisissez «\u00a0Désactivé\u00a0», puis confirmez.", "Choose \"Off\", then say yes.")}</li>
            <li>{tx("Revenez et double-cliquez de nouveau sur le programme.", "Come back and double-click the program again.")}</li>
          </ol>
          <a data-testid="blocked-open-setting" href={SMART_APP_CONTROL_URL} className={`flex w-full items-center justify-between rounded-full border border-border py-2 pl-5 pr-2 font-semibold hover:bg-muted ${FOCUS}`}>
            {tx("Ouvrir le réglage Windows", "Open the Windows setting")}
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-muted"><ArrowUpRight className="h-4 w-4" aria-hidden="true" /></span>
          </a>
          <p className="text-xs text-muted-foreground">
            {tx(
              "Rien ne s'ouvre ? Sur l'ordinateur de la pharmacie : Sécurité Windows, Contrôle des applications et du navigateur, Paramètres du Contrôle intelligent des applications.",
              "Nothing opens? On the pharmacy computer: Windows Security, App & browser control, Smart App Control settings.",
            )}
          </p>
        </div>
      )}

      {seen !== "" && (
        <button type="button" data-testid="blocked-back" onClick={() => go("")} className={`mt-2 min-h-11 rounded-full font-semibold underline underline-offset-4 ${FOCUS}`}>
          {tx("Retour", "Back")}
        </button>
      )}
    </div>
  )
}
