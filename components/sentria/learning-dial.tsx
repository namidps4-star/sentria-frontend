"use client"

import { useEffect, useState } from "react"

import { useTx } from "@/lib/i18n"

/* How many days of lists SentrIA has read, as a dial (founder's reference, 2026-12-24). The light around the disc is his
 * choice for this one screen, against the "no glow" rule. The arc runs from the lower left to the lower right. */

const C = 250
const RING = 228
const DISC = 147
const START = 135
const SWEEP = 270

const at = (angle: number, radius: number) => {
  const a = (angle * Math.PI) / 180
  return [C + radius * Math.cos(a), C + radius * Math.sin(a)] as const
}
const path = () => {
  const [x1, y1] = at(START, RING)
  const [x2, y2] = at(START + SWEEP, RING)
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${RING} ${RING} 0 1 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`
}

export function LearningDial({ days, of }: { days: number; of: number }) {
  const tx = useTx()
  const share = Math.min(1, Math.max(0, days / of))
  // The hand sweeps to its place once. With reduced motion it is there at once (motion-reduce below).
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(share))
    return () => cancelAnimationFrame(frame)
  }, [share])

  const [sx, sy] = at(START, RING)
  const [ex, ey] = at(START + SWEEP, RING)
  const move = "transition-all duration-[1400ms] ease-[cubic-bezier(0.2,0.7,0.2,1)] motion-reduce:transition-none"

  return (
    <div
      role="progressbar"
      aria-label={tx("Jours de listes", "Days of lists")}
      aria-valuemin={0}
      aria-valuemax={of}
      aria-valuenow={days}
      className="relative mx-auto aspect-[500/440] w-full max-w-[460px]"
    >
      <svg viewBox="0 0 500 440" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
        <defs>
          <filter id="dial-far" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="38" /></filter>
          <filter id="dial-near" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="9" /></filter>
          <radialGradient id="dial-disc"><stop offset="0" stopColor="#191b15" /><stop offset="0.72" stopColor="#121310" /><stop offset="1" stopColor="#030402" /></radialGradient>
        </defs>
        <circle cx={C} cy={C} r={DISC + 26} fill="#7fae12" opacity="0.6" filter="url(#dial-far)" />
        <circle cx={C} cy={C} r={DISC + 3} fill="#b9ee2f" opacity="0.9" filter="url(#dial-near)" />
        <path d={path()} fill="none" stroke="#fff" strokeOpacity="0.22" strokeWidth="1.5" />
        <path d={path()} pathLength={1} fill="none" stroke="#b9ee2f" strokeWidth="3.5" strokeDasharray={`${shown} 2`} className={move} />
        <circle cx={sx} cy={sy} r="4" fill="#9aa08c" />
        <circle cx={ex} cy={ey} r="4" fill="#9aa08c" />
        <circle cx={C} cy={C} r={DISC} fill="url(#dial-disc)" />
        <g className={move} style={{ transform: `rotate(${START + SWEEP * shown}deg)`, transformOrigin: `${C}px ${C}px` }}>
          <line x1={C + 82} y1={C} x2={C + RING} y2={C} stroke="#b9ee2f" strokeOpacity="0.9" strokeWidth="1.5" />
          <circle cx={C + RING} cy={C} r="5" fill="#b9ee2f" />
        </g>
      </svg>
      <p className="absolute inset-x-0 top-[56.8%] -translate-y-1/2 text-center text-white">
        <span className="block font-heading text-[clamp(64px,19vw,92px)] font-extralight leading-none">{days}</span>
        <span className="mt-1 block text-[15px] text-white/75">{tx(`sur ${of} jours`, `of ${of} days`)}</span>
      </p>
    </div>
  )
}

/** A line of firs down a slope: small uneven spikes, the same on every visit. */
function firs(from: number, to: number, top: number, bottom: number, tall: number) {
  const step = from < to ? 9 : -9
  const points: string[] = [`M ${from} 700 L ${from} ${top}`]
  for (let x = from, n = 0; from < to ? x < to : x > to; x += step, n++) {
    const along = (x - from) / (to - from)
    const ground = top + (bottom - top) * along ** 0.85
    const height = tall * (0.45 + 0.55 * Math.abs(Math.sin(n * 2.3) * Math.cos(n * 0.7))) * (1 - along * 0.5)
    points.push(`L ${x + step / 2} ${(ground - height).toFixed(1)} L ${x + step} ${ground.toFixed(1)}`)
  }
  return `${points.join(" ")} L ${to} 700 Z`
}

/** Wooded slopes in the mist, behind the dial. Drawn, no photo. */
export function LearningGround() {
  return (
    <svg aria-hidden="true" viewBox="0 0 1200 600" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full">
      <defs>
        <radialGradient id="ground-sky" cx="0.5" cy="0.42" r="0.75"><stop offset="0" stopColor="#1f2616" /><stop offset="0.55" stopColor="#12150d" /><stop offset="1" stopColor="#0a0b08" /></radialGradient>
        <linearGradient id="ground-near" x1="0" y1="0" x2="0" y2="1"><stop offset="0.2" stopColor="#0a0c07" /><stop offset="1" stopColor="#060704" /></linearGradient>
        <filter id="ground-far-blur"><feGaussianBlur stdDeviation="4" /></filter>
        <filter id="ground-near-blur"><feGaussianBlur stdDeviation="1.6" /></filter>
      </defs>
      <rect width="1200" height="600" fill="url(#ground-sky)" />
      <path d={firs(-20, 760, 210, 600, 46)} fill="#171c10" filter="url(#ground-far-blur)" />
      <path d={firs(1220, 500, 260, 610, 46)} fill="#161b0f" filter="url(#ground-far-blur)" />
      <path d={firs(-20, 520, 350, 640, 64)} fill="url(#ground-near)" filter="url(#ground-near-blur)" />
      <path d={firs(1220, 740, 390, 640, 64)} fill="url(#ground-near)" filter="url(#ground-near-blur)" />
    </svg>
  )
}
