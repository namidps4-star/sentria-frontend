/** What a medicine comes in, read from its name in the pharmacy's list. A box when the name does not say. */
export type PackShape = "box" | "bottle" | "dropper" | "sachet" | "tube"

const SHAPES: [PackShape, RegExp][] = [
  ["dropper", /collyre|gouttes?|\bgtt|eye drops?|drops?\b/i],
  ["sachet", /sachet|\bsels?\b|\bsalts?\b|poudre|powder|\bsro\b|\bors\b/i],
  ["tube", /cr[eèé]me|pommade|\bgel\b|\bcream|ointment|\btube/i],
  ["bottle", /sirop|syrup|suspension|\bsusp|solution|flacon|\bfl\b|bottle/i],
]
export const packShape = (name: string): PackShape => SHAPES.find(([, words]) => words.test(name))?.[0] ?? "box"

/** The two short lines on the pack: the first word of the name (two when both are short), and the strength when there is one. */
export function packWords(name: string): [string, string] {
  const [first = "", second = ""] = name.trim().split(/\s+/)
  const word = /^\p{L}+$/u.test(second) && first.length + second.length < 10 ? `${first} ${second}` : first
  const strength = name.match(/\d+(?:[.,]\d+)?\s?(?:mg|mcg|µg|g|ml|ui|iu|%)(?![a-z])/i)?.[0] ?? ""
  return [word.length > 12 ? `${word.slice(0, 11)}…` : word, strength]
}

const INK = "#141414"
const LIME = "var(--brand)"
/** Front, side, top, words, stripe. Which one a product gets follows its name, so it never changes. */
const COLOURS = [
  [INK, "#2c2c2a", "#4a4a47", "#ffffff", LIME],
  ["#e9e9e6", "#cfcfca", "#f6f6f4", INK, INK],
  [LIME, "#9fcf1f", "#d5f57a", INK, INK],
] as const
const pick = (name: string) => COLOURS[[...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % COLOURS.length]

/** A drawing of a pack, not a photo: SentrIA has no picture of the real product. */
export function OrderPack({ name }: { name: string }) {
  const [front, side, top, ink, stripe] = pick(name)
  const [word, strength] = packWords(name)
  const shape = packShape(name)
  const size = (room: number) => Math.min(8.6, room / Math.max(1, word.length * 0.62))
  const label = (x: number, y: number, room: number, fill: string) => (
    <g fill={fill} fontWeight="700">
      <text x={x} y={y} fontSize={size(room)}>{word}</text>
      <text x={x} y={y + 9} fontSize="6.8">{strength}</text>
    </g>
  )
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true" data-pack={shape} strokeLinejoin="round">
      {/* The edge keeps a black pack apart from a black page. */}
      <g stroke="var(--border)" strokeWidth="1">
        {shape === "box" && (
          <>
            <path d="M10 34 66 40v46L10 78z" fill={front} />
            <path d="M66 40 90 30v44L66 86z" fill={side} />
            <path d="M10 34 36 25 90 30 66 40z" fill={top} />
          </>
        )}
        {shape === "sachet" && <path d="M26 12h48l3 5v66l-3 5H26l-3-5V17z" fill={front} />}
        {shape === "bottle" && (
          <>
            <rect x="37" y="9" width="26" height="13" rx="2" fill={stripe} />
            <path d="M40 23h20c7 4 10 9 10 16v45a5 5 0 0 1-5 5H35a5 5 0 0 1-5-5V39c0-7 3-12 10-16z" fill={front} />
          </>
        )}
        {shape === "dropper" && (
          <>
            <path d="M46 8h8l3 14H43z" fill={stripe} />
            <rect x="40" y="22" width="20" height="13" rx="2" fill={stripe} />
            <path d="M41 36h18c8 3 11 8 11 15v31a6 6 0 0 1-6 6H36a6 6 0 0 1-6-6V51c0-7 3-12 11-15z" fill={front} />
          </>
        )}
        {shape === "tube" && (
          <>
            <path d="M24 10h52l-7 64H31z" fill={front} />
            <rect x="35" y="75" width="30" height="14" rx="2" fill={stripe} />
          </>
        )}
      </g>
      {shape === "box" && (
        <>
          <path d="M10 64 66 71v7L10 71z" fill={stripe} />
          <g transform="skewY(6)">{label(16, 48, 46, ink)}</g>
        </>
      )}
      {shape === "sachet" && (
        <>
          <path d="M24 22h52M24 78h52" stroke={ink} strokeOpacity=".4" strokeWidth="1.2" strokeDasharray="2 2" />
          {label(29, 48, 42, ink)}
        </>
      )}
      {(shape === "bottle" || shape === "dropper") && (
        <>
          <rect x="30" y="50" width="40" height="27" fill="#ffffff" />
          {label(34, 61, 33, INK)}
        </>
      )}
      {shape === "tube" && label(34, 36, 33, ink)}
    </svg>
  )
}
