"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { useTx } from "@/lib/i18n"
import { AlertTriangle, Radio, Upload } from "@/lib/icons"
import { cleanTag, tagsFromFile, TagKeys } from "@/lib/tag-reader"
import { cn } from "@/lib/utils"

/* Where the reader's labels arrive (PH-RFID). While it listens, the keys of a reader go to `onTags` and to nothing else on
 * the page: a reader presses Enter after each label, which would otherwise press the button touched last. A field a person
 * types in is left alone. */

const typing = (el: EventTarget | null) => el instanceof HTMLElement && el.dataset.reader === undefined && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))

export const LINK = "min-h-11 font-semibold underline underline-offset-4 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"

export function TagReaderBox({ on, onTags }: { on: boolean; onTags: (tags: string[]) => void }) {
  const tx = useTx()
  const field = useRef<HTMLInputElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const give = useRef(onTags)
  const readField = useRef(() => {})
  const pause = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [last, setLast] = useState<string | null>(null)
  const [problem, setProblem] = useState<"stuck" | "file" | null>(null)
  const [help, setHelp] = useState(false)
  useEffect(() => { give.current = onTags }, [onTags])

  const take = useCallback((tags: string[]) => {
    setProblem(null)
    setLast(tags[tags.length - 1])
    give.current(tags)
  }, [])

  /* What a phone wrote in the field: read once it is whole, never while a longer number may still be coming. */
  useEffect(() => {
    readField.current = () => {
      clearTimeout(pause.current)
      const parts = (field.current?.value ?? "").split(/[\s,;]+/).filter(Boolean)
      if (field.current) field.current.value = ""
      const tags = parts.flatMap((part) => cleanTag(part) ?? [])
      if (tags.length) take([...new Set(tags)])
      else if (parts.join("").length > 7) setProblem("stuck")
    }
  }, [take])
  const wait = () => {
    clearTimeout(pause.current)
    pause.current = setTimeout(() => readField.current(), 500)
  }

  useEffect(() => {
    if (!on) return
    const keys = new TagKeys((tag) => take([tag]), () => setProblem("stuck"))
    const press = (event: KeyboardEvent) => {
      if (typing(event.target)) return
      const whole = event.key === "Enter" && !!field.current?.value
      if (whole) readField.current()
      else if (!keys.press(event)) return
      event.preventDefault()
      event.stopPropagation()
    }
    // Some phones hand the text to a field and send no key, so a field waits for it. It opens no keyboard (inputMode none).
    const rest = () => { if (!typing(document.activeElement)) field.current?.focus({ preventScroll: true }) }

    rest()
    window.addEventListener("keydown", press, true)
    window.addEventListener("pointerup", rest)
    window.addEventListener("focus", rest)
    return () => {
      keys.clear()
      clearTimeout(pause.current)
      window.removeEventListener("keydown", press, true)
      window.removeEventListener("pointerup", rest)
      window.removeEventListener("focus", rest)
    }
  }, [on, take])


  const fromFile = async (picked: File | undefined) => {
    if (file.current) file.current.value = ""
    if (!picked) return
    const tags = picked.size < 10_000_000 ? tagsFromFile(await picked.text()) : []
    if (tags.length) take(tags)
    else setProblem("file")
  }

  return (
    <div data-testid="reader" data-on={on} className="border-t border-border pt-4 text-sm">
      <input ref={field} data-reader="" data-testid="reader-field" inputMode="none" autoComplete="off" autoCorrect="off" spellCheck={false} aria-label={tx("Étiquettes du lecteur", "Labels from the reader")} onChange={wait} className="sr-only" />
      <input ref={file} type="file" data-testid="reader-file" accept=".csv,.txt,text/csv,text/plain" aria-label={tx("Fichier du lecteur (CSV)", "File from the reader (CSV)")} tabIndex={-1} onChange={(e) => void fromFile(e.target.files?.[0])} className="sr-only" />
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <p data-testid="reader-state" role="status" className="flex min-h-11 items-center gap-2 font-medium">
          <Radio className={cn("h-4 w-4 shrink-0", !last && "text-muted-foreground")} aria-hidden="true" />
          {last ? <span>{tx("Dernière étiquette reçue :", "Last label received:")} <span className="whitespace-nowrap">…{last.slice(-6)}</span></span> : tx("SentrIA attend le lecteur.", "SentrIA is waiting for the reader.")}
        </p>
        <span className="flex flex-wrap gap-x-5">
          <button type="button" data-testid="reader-help" aria-expanded={help} onClick={() => setHelp(!help)} className={LINK}>{tx("Régler le lecteur", "Set up the reader")}</button>
          <button type="button" data-testid="reader-import" onClick={() => file.current?.click()} className={cn(LINK, "inline-flex items-center gap-1.5")}>
            <Upload className="h-4 w-4" aria-hidden="true" />
            {tx("Fichier du lecteur", "File from the reader")}
          </button>
        </span>
      </div>
      {problem && (
        <p role="alert" data-testid="reader-problem" className="mt-2 flex items-start gap-2 rounded-2xl bg-[var(--tag-watch-bg)] px-4 py-3 font-medium text-[var(--tag-watch-fg)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {problem === "file"
            ? tx("Aucune étiquette dans ce fichier. Il faut un fichier CSV ou texte, avec les numéros EPC.", "No label in this file. It must be a CSV or text file, with the EPC numbers.")
            : tx("SentrIA n'a pas compris ce numéro. Réglez le lecteur pour qu'il appuie sur Entrée après chaque étiquette.", "SentrIA did not understand that number. Set the reader to press Enter after each label.")}
        </p>
      )}
      {help && (
        <ol data-testid="reader-steps" className="mt-2 max-w-[64ch] list-decimal space-y-1.5 pl-5 text-[15px] leading-6">
          <li>{tx("Reliez le lecteur à cet appareil, par Bluetooth ou par câble.", "Connect the reader to this device, by Bluetooth or by cable.")}</li>
          <li>{tx("Dans ses réglages, choisissez le mode clavier (« HID » ou « keyboard »).", "In its settings, choose keyboard mode (\"HID\" or \"keyboard\").")}</li>
          <li>{tx("Faites-lui envoyer le numéro EPC, puis Entrée, après chaque étiquette.", "Make it send the EPC number, then Enter, after each label.")}</li>
          <li>{tx("Lisez une étiquette. Son numéro s'affiche ici.", "Read one label. Its number shows here.")}</li>
          <li>{tx("Pas de mode clavier ? Lisez avec l'application du lecteur, puis donnez son fichier.", "No keyboard mode? Read with the reader's own app, then give its file.")}</li>
        </ol>
      )}
    </div>
  )
}
