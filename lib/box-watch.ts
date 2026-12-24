import { readBox, type Box } from "@/lib/gs1"
import type { Seen } from "@/lib/box-camera"

/* Which box the camera is on (PH-SCAN). The camera sees the same box many times a second, and often both of its codes:
 *   - the square wins, because it holds the lot and the date. A long barcode waits a moment for it;
 *   - a long barcode must be read twice the same: a wrong read can pass the check digit;
 *   - a box just handled is ignored until it has left the picture. */

const WAIT_FOR_SQUARE = 700
const GONE_AFTER = 1200
const NOT_A_PRODUCT = 6

export type Found = { kind: "box"; box: Box; square: boolean } | { kind: "other" } | null

export function makeWatch() {
  let bar: { code: string; since: number; times: number } | null = null
  let handled: { code: string; last: number } | null = null
  let other = 0

  return {
    look(seen: Seen[], now: number): Found {
      const boxes = seen.map((s) => ({ box: readBox(s.text), square: s.square })).filter((b): b is { box: Box; square: boolean } => b.box !== null)

      if (handled) {
        const code = handled.code
        if (boxes.some((b) => b.box.code === code)) handled.last = now
        else if (now - handled.last > GONE_AFTER) handled = null
      }

      const fresh = boxes.filter((b) => b.box.code !== handled?.code)
      const square = fresh.find((b) => b.square)
      if (square) return { kind: "box", box: square.box, square: true }

      if (seen.length && !boxes.length) {
        other += 1
        if (other >= NOT_A_PRODUCT) {
          other = 0
          return { kind: "other" }
        }
      } else other = 0

      const line = fresh[0]
      if (!line) {
        if (bar && now - bar.since > GONE_AFTER * 2) bar = null
        return null
      }

      bar = bar?.code === line.box.code ? { ...bar, times: bar.times + 1 } : { code: line.box.code, since: now, times: 1 }
      return bar.times >= 2 && now - bar.since >= WAIT_FOR_SQUARE ? { kind: "box", box: line.box, square: false } : null
    },
    /** The person saved or left this box. */
    handled(code: string, now: number) {
      handled = { code, last: now }
      bar = null
    },
  }
}
