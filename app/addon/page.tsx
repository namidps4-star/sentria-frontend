import type { Metadata } from "next"

import { ADDON_PAGE } from "@/lib/addon-page"
import { LEGAL_ADDRESS, LEGAL_COMPANY, legalEmail } from "@/lib/legal"

/* What the Chrome add-on does and what it keeps (F-ADDON): public, and in plain HTML. The Chrome Web Store asks for this
 * address as the add-on's privacy policy, and the add-on links to it before it reaches a new site. */
export const metadata: Metadata = {
  title: "SentrIA, extension Chrome",
  robots: { index: false, follow: false },
}

export default async function Page({ searchParams }: { searchParams: Promise<{ lang?: string | string[] }> }) {
  const lang = (await searchParams).lang === "en" ? 1 : 0
  const tx = (fr: string, en: string) => (lang ? en : fr)
  const email = legalEmail()

  return (
    <main lang={tx("fr", "en")} className="min-h-screen bg-background px-6 py-12 text-foreground sm:py-20">
      <div className="mx-auto max-w-[42rem]">
        <a href={tx("/addon?lang=en", "/addon?lang=fr")} data-testid="addon-lang" lang={tx("en", "fr")} className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
          {tx("Read in English", "Lire en français")}
        </a>
        <h1 className="mt-6 font-heading text-[40px] font-normal leading-[1.05] tracking-[-0.045em] sm:text-[56px]">
          {tx("L'extension Chrome de SentrIA", "SentrIA's Chrome extension")}
        </h1>
        <p className="mt-4 text-lg leading-7">{tx("Ce qu'elle fait, ce qu'elle garde, et où cela va.", "What it does, what it keeps, and where it goes.")}</p>
        {ADDON_PAGE.map((part) => (
          <section key={part.title[1]} className="mt-10 border-t border-border pt-5">
            <h2 className="text-xl font-semibold tracking-tight">{part.title[lang]}</h2>
            {part.body.map((line) => <p key={line[1]} className="mt-3 text-[16px] leading-7">{line[lang]}</p>)}
          </section>
        ))}
        <section className="mt-10 border-t border-border pt-5">
          <h2 className="text-xl font-semibold tracking-tight">{tx("Qui nous sommes", "Who we are")}</h2>
          <p className="mt-3 text-[16px] leading-7">{LEGAL_COMPANY}, {LEGAL_ADDRESS}.</p>
          <p className="mt-3 break-words text-[16px] leading-7">
            {email ? tx(`Une question : ${email}.`, `A question: ${email}.`) : tx("Une question : dans SentrIA, ouvrez Aide et retours.", "A question: in SentrIA, open Help & feedback.")}
          </p>
        </section>
      </div>
    </main>
  )
}
