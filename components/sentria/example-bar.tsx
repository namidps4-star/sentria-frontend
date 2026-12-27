"use client"

import { useTx } from "@/lib/i18n"
import type { Example } from "@/lib/order-example"
import { cn } from "@/lib/utils"

type Choice<K extends string> = [K | null, string]
type Props<K extends string> = { shown: K | null; onPick: (next: K | null) => void; choices: Choice<K>[]; note: string }

/** On a test link only: the real page, or made-up ones to try it. */
export function TestBar<K extends string>({ shown, onPick, choices, note }: Props<K>) {
  const tx = useTx()
  return (
    <div data-testid="example-bar" className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2">
      <div role="group" aria-label={tx("Lien de test", "Test link")} className="flex flex-wrap gap-2">
        {choices.map(([id, name]) => (
          <button
            key={name}
            type="button"
            aria-pressed={shown === id}
            onClick={() => onPick(id)}
            className={cn("min-h-11 rounded-full border border-border px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2", shown === id ? "bg-brand text-brand-foreground" : "bg-card hover:bg-muted")}
          >
            {name}
          </button>
        ))}
      </div>
      <p role="status" className="text-sm font-medium">{shown && note}</p>
    </div>
  )
}

/** The order check: the real pharmacy, or made-up medicines. */
export function ExampleBar({ shown, onPick }: { shown: Example | null; onPick: (next: Example | null) => void }) {
  const tx = useTx()
  const choices: Choice<Example>[] = [
    [null, tx("Ma pharmacie", "My pharmacy")],
    ["learning", tx("Exemple : jour 1", "Example: day 1")],
    ["order", tx("Exemple : commande", "Example: order list")],
    ["mine", tx("Essai : mes grossistes", "Try: my wholesalers")],
  ]
  const note = shown === "mine"
    ? tx("Vos grossistes et de vrais produits, une boîte chacun. Leur site et leur panier sont vrais : videz le panier après l'essai. Rien n'est enregistré dans SentrIA.", "Your wholesalers and real products, one box each. Their site and their cart are real: empty the cart after the try. Nothing is saved in SentrIA.")
    : tx("Exemple. Produits inventés, rien n'est enregistré.", "Example. Made-up medicines, nothing is saved.")
  return <TestBar shown={shown} onPick={onPick} choices={choices} note={note} />
}
