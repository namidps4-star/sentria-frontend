/* The title and description search engines show, in both languages, in one
   place. app/layout.tsx serves the French pair (what a crawler reads at
   build time) and components/sentria/document-language.tsx swaps in the
   pair for the language the visitor chose.

   Target phrases, one page and one main phrase each:
     fr: "décision opérationnelle"
     en: "operational decision software"
   Markets: West Africa (Benin, Côte d'Ivoire, Senegal) and East Africa
   (Kenya, Uganda). Change the phrases here and in docs/google-search-console.md.

   i18n-ignore-start: search metadata, both languages kept */
export const SEO = {
  fr: {
    title: "SentrIA | Logiciel de décision opérationnelle",
    description:
      "SentrIA montre la preuve, la confiance, l'impact et l'action recommandée pour chaque risque opérationnel. Votre équipe décide plus vite, et le résultat revient.",
  },
  en: {
    title: "SentrIA | Operational decision software with evidence",
    description:
      "SentrIA shows the evidence, confidence, impact, and recommended action for every operational risk. So your team decides faster and the outcome feeds back.",
  },
} as const
/* i18n-ignore-end */

export const TITLE_LIMIT = 60
export const DESCRIPTION_LIMIT = 160
