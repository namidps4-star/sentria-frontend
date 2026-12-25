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

/** The Wholesalers tab. On a test link, two made-up screens of "buy back and resell" (F-BUYBACK) can be tried too. */
export function WholesalersPage() {
  const tx = useTx()
  const [test, setTest] = useState(false)
  const [screen, setScreen] = useState<Screen | null>(null)
  // Read after the first render: the server does not know the address.
  useEffect(() => setTest(isTestLink(window.location.hostname)), [])
  if (!test) return <WholesalerLinksView />
  return (
    <>
      <TestBar<Screen>
        shown={screen}
        onPick={setScreen}
        choices={[
          [null, tx("Mes grossistes", "My wholesalers")],
          ["wholesaler", tx("Exemple : le grossiste", "Example: the wholesaler")],
          ["pharmacy", tx("Exemple : la pharmacie", "Example: the pharmacy")],
        ]}
        note={tx("Exemple. Pharmacies inventées, rien n'est envoyé. Pas encore disponible.", "Example. Made-up pharmacies, nothing is sent. Not live yet.")}
      />
      {/* Kept while the two screens are switched: a question asked on one is answered on the other. */}
      <div hidden={!screen}><Example key={tx("fr", "en")} screen={screen ?? "wholesaler"} onScreen={setScreen} /></div>
      {!screen && <WholesalerLinksView />}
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
