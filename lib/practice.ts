/* The practice wholesaler's pages and the order file it reads (F-PRACTICE). Pure, so the server page and the tests use it too. */

export const PRACTICE_PAGES = ["home", "import", "cart"] as const
export type PracticePage = (typeof PRACTICE_PAGES)[number]
export type PracticeLine = { code: string; name: string; qty: number }

/** The products of an order file, as this site reads it: a code, a name, a number of boxes. A line it cannot read is left out. */
export function readPracticeFile(text: string): PracticeLine[] {
  return text.split(/\r?\n/).flatMap((line) => {
    const [code, name, qty] = line.split(";")
    return /^\d{13}$/.test(code) && name && /^[1-9]\d{0,4}$/.test(qty ?? "") ? [{ code, name, qty: Number(qty) }] : []
  })
}
