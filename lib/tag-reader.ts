/* What a radio label reader sends (PH-RFID). Most hand readers can act as a keyboard: they type the number of each label
 * and press Enter. That works on any computer or phone with nothing to install, so it is how SentrIA listens. A reader
 * that cannot do it gives a file (tagsFromFile). */

const TAG = /^(?:[0-9A-F]{24}|[0-9A-F]{32})$/

/** The number as it is kept, or null: 96 or 128 bits, the two sizes sold for boxes. All zeros is a label nobody wrote on. */
export function cleanTag(text: string): string | null {
  const tag = text.trim().toUpperCase()
  return TAG.test(tag) && /[^0]/.test(tag) ? tag : null
}

type Key = { key: string; code: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean }

/** A pause this long ends a number, for a reader that presses no Enter. */
const PAUSE = 500
/** A reader set to "return and line" presses Enter twice. */
const TWICE = 150
/** Fewer keys than this are a person's, not a label. */
const A_FEW = 8

/** Turns typed keys into label numbers. A reader types as if the keyboard were American. On a French one its "1" comes out
 * as "&" and its "A" as "Q". So the letters are kept twice, by what they wrote and by which key was hit, and the one that
 * is a number wins. */
export class TagKeys {
  private wrote = ""
  private hit = ""
  private timer: ReturnType<typeof setTimeout> | null = null
  private last = -Infinity

  constructor(private readonly onTag: (tag: string) => void, private readonly onBad: () => void) {}

  /** True when the key belongs to a label, so the page must not act on it. */
  press(event: Key): boolean {
    if (event.ctrlKey || event.metaKey || event.altKey) return false

    if (event.key === "Enter" || event.key === "Tab") {
      if (!this.wrote) return performance.now() - this.last < TWICE
      this.end()
      return true
    }
    if (event.key === " ") return this.wrote !== ""
    if (event.key.length !== 1) return false

    this.wrote += event.key
    this.hit += /^(?:Digit|Numpad|Key)([0-9A-Z])$/.exec(event.code)?.[1] ?? "?"
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => this.end(), PAUSE)
    return true
  }

  /** The number typed so far is whole. */
  end(): void {
    const { wrote, hit } = this
    this.clear()
    if (!wrote) return
    this.last = performance.now()

    const tag = cleanTag(wrote) ?? cleanTag(hit)
    if (tag) this.onTag(tag)
    else if (wrote.length >= A_FEW) this.onBad()
  }

  clear(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.wrote = ""
    this.hit = ""
  }
}

const cells = (line: string) => line.split(/[,;\t|]/).map((cell) => cell.trim().replace(/^"|"$/g, ""))
// Some programs write "E280 1160 ..." or "0xE280...".
const inCell = (cell: string) => cleanTag(cell.replace(/^0x/i, "").replace(/[\s-]/g, ""))

/** The label numbers of a reader's own file, once each. A file can hold two numbers per label, its own (EPC) and the
 * maker's (TID): the column named EPC is read, or else the first one that holds label numbers. */
export function tagsFromFile(text: string): string[] {
  const lines = text.replace(/^\ufeff/, "").split(/\r\n|\r|\n/).map(cells)
  const width = Math.max(0, ...lines.slice(0, 200).map((line) => line.length))
  const holds = Array.from({ length: width }, (_, c) => lines.some((line) => inCell(line[c] ?? "")))
  const named = lines.slice(0, 30).map((line) => line.findIndex((cell, c) => holds[c] && /\bEPC\b/i.test(cell))).find((c) => c >= 0)
  const column = named ?? holds.indexOf(true)

  return column < 0 ? [] : [...new Set(lines.flatMap((line) => inCell(line[column] ?? "") ?? []))]
}
