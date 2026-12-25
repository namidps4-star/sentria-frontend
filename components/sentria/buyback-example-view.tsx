"use client"

import { useEffect, useState } from "react"

import { exampleDeals, type Answer, type Deal } from "@/lib/buyback-example"
import { useTx } from "@/lib/i18n"
import { isTestLink } from "@/lib/order-example"
import { BuybackPharmacy } from "./buyback-pharmacy"
import { BuybackWholesaler } from "./buyback-wholesaler"
import { TestBar } from "./example-bar"
import { WholesalerLinksView } from "./wholesaler-links-view"

type Screen = "wholesaler" | "pharmacy"

/** The department this is for. A pharmacy, a vet outlet or any other department never sees it. */
const WHOLESALER = "grossiste-pharma"

/** The Wholesalers tab. On a test link, the wholesaler department can try two made-up screens of "buy back and resell" (F-BUYBACK). */
export function WholesalersPage() {
  const tx = useTx()
  const [test, setTest] = useState(false)
  const [screen, setScreen] = useState<Screen | null>(null)
  const [department, setDepartment] = useState<string | null>(null)
  // Read after the first render: the server does not know the address.
  useEffect(() => setTest(isTestLink(window.location.hostname)), [])
  const offered = test && department === WHOLESALER
  const example = offered ? screen : null
  return (
    <>
      {offered && <TestBar<Screen>
        shown={example}
        onPick={setScreen}
        choices={[
          [null, tx("Mes grossistes", "My wholesalers")],
          ["wholesaler", tx("Exemple : racheter et revendre", "Example: buy back and resell")],
          ["pharmacy", tx("Exemple : ce que voit la pharmacie", "Example: what the pharmacy sees")],
        ]}
        note={tx("Exemple. Pharmacies inventées, rien n'est envoyé. Pas encore disponible.", "Example. Made-up pharmacies, nothing is sent. Not live yet.")}
      />}
      {/* Kept while the two screens are switched: a question asked on one is answered on the other. */}
      {offered && <div hidden={!example}><Example key={tx("fr", "en")} screen={example ?? "wholesaler"} onScreen={setScreen} /></div>}
      {/* Kept too: it knows the department on screen. */}
      <div hidden={!!example}><WholesalerLinksView onDepartment={setDepartment} /></div>
    </>
  )
}

function Example({ screen, onScreen }: { screen: Screen; onScreen: (next: Screen) => void }) {
  const tx = useTx()
  const [deals, setDeals] = useState<Deal[]>(() => exampleDeals(tx))
  const change = (id: string, next: Partial<Deal>) => setDeals((now) => now.map((d) => (d.id === id ? { ...d, ...next } : d)))
  const reset = () => { setDeals(exampleDeals(tx)); onScreen("wholesaler") }

  return screen === "wholesaler" ? (
    <BuybackWholesaler deals={deals} onAsk={(id) => change(id, { asked: true })} onDelivered={(id) => change(id, { delivered: true })} onPharmacy={() => onScreen("pharmacy")} onReset={reset} />
  ) : (
    <BuybackPharmacy deals={deals} onAnswer={(id, side, says: Answer) => change(id, side === "from" ? { fromSays: says } : { toSays: says })} onWholesaler={() => onScreen("wholesaler")} />
  )
}
