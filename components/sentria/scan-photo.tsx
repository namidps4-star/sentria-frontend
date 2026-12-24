"use client"

import { Camera, Loader2 } from "@/lib/icons"
import { cn } from "@/lib/utils"

type Tx = (fr: string, en: string) => string
export type PhotoState = "idle" | "reading" | { problem: string }

const words: Record<string, [string, string]> = {
  photo_unread: ["Rien de lisible. Approchez-vous, sans reflet, et reprenez.", "Nothing could be read. Move closer, avoid shine, and try again."],
  photo_invalid: ["La photo est ratée. Reprenez-la.", "The photo failed. Take it again."],
  read_limit: ["Trop de photos. Recopiez le lot et la date.", "Too many photos. Copy the lot and the date."],
  network: ["Pas de réseau. Reprenez, ou recopiez le lot et la date.", "No network. Try again, or copy the lot and the date."],
}

/** The round button over the camera: one tap reads the name, the lot and the date printed on the box (PH-READ). */
export function PhotoButton({ state, named, onShoot, onFile, tx }: { state: PhotoState; named: boolean; onShoot: () => void; onFile: (photo: File) => void; tx: Tx }) {
  const reading = state === "reading"

  return (
    <div className="absolute inset-x-0 bottom-3 flex flex-col items-center gap-2 px-3">
      <p role="status" data-testid="scan-photo-state" className="rounded-full bg-black/75 px-4 py-2 text-center text-sm font-semibold text-white">
        {reading ? tx("SentrIA lit…", "SentrIA is reading…") : typeof state === "object"
          ? tx(...(words[state.problem] ?? ["La lecture photo n'est pas disponible. Recopiez le lot et la date.", "Reading photos is not available. Copy the lot and the date."]))
          : named ? tx("Montrez le lot et la date, puis appuyez", "Show the lot and the date, then tap") : tx("Montrez le nom, le lot et la date", "Show the name, the lot and the date")}
      </p>
      <button
        type="button"
        data-testid="scan-photo"
        onClick={onShoot}
        disabled={reading}
        aria-label={tx("Lire le lot et la date en photo", "Read the lot and the date from a photo")}
        className={cn("flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-brand text-brand-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white", !reading && "active:scale-95")}
      >
        {reading ? <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" /> : <Camera className="h-7 w-7" aria-hidden="true" />}
      </button>
      {/* The phone's own camera app: it focuses and zooms, which a page cannot do on an iPhone. */}
      {!reading && (
        <label className="absolute bottom-2 right-3 flex min-h-12 cursor-pointer items-center rounded-full bg-black/75 px-4 text-sm font-semibold text-white focus-within:ring-4 focus-within:ring-white">
          {tx("Plus net", "Sharper")}
          <input type="file" accept="image/*" capture="environment" data-testid="scan-photo-file" className="sr-only" aria-label={tx("Prendre une photo plus nette avec l'appareil photo", "Take a sharper photo with the phone's camera")} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) onFile(file) }} />
        </label>
      )}
    </div>
  )
}
