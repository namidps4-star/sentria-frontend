/* The phone's camera, reading box codes (PH-SCAN). Chrome on Android lends Google's own barcode reader: it looks at the
 * whole view. Ours reads the middle on every phone (iPhones lend none), and takes over when Google's finds nothing.
 * The picture is read on the phone and never leaves it. */

export type Seen = { text: string; square: boolean }
export type CameraProblem = "denied" | "none" | "failed"
export type BoxCamera = { stop: () => void; light: ((on: boolean) => Promise<void>) | null }

/** The middle of the picture, where the frame is drawn, is read at full detail: the squares on a box are small. */
const PART = 0.85
const MAX_SIDE = 1100
const PAUSE = 90

async function loadReader() {
  const { prepareZXingModule, readBarcodes } = await import("zxing-wasm/reader")
  // Served by us, not by the library's default CDN.
  const wasm = new URL("zxing-wasm/reader/zxing_reader.wasm", import.meta.url).href
  await prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? wasm : prefix + path) }, fireImmediately: true })

  return async (image: ImageData): Promise<Seen[]> => {
    const found = await readBarcodes(image, {
      formats: ["DataMatrix", "QRCode", "EAN13", "EAN8", "UPCA", "Code128", "ITF14"], textMode: "Plain", maxNumberOfSymbols: 4,
    })
    return found.filter((r) => r.isValid).map((r) => ({ text: r.text, square: r.format === "DataMatrix" || r.format === "QRCode" }))
  }
}

type Found = { rawValue: string; format: string; boundingBox: DOMRectReadOnly }
type Detector = { detect: (from: HTMLVideoElement) => Promise<Found[]> }
type DetectorMaker = { new (options: { formats: string[] }): Detector; getSupportedFormats: () => Promise<string[]> }

/** Google's reader when this browser lends it, else null. */
async function phoneReader(): Promise<((video: HTMLVideoElement) => Promise<Seen[]>) | null> {
  const Maker = (window as unknown as { BarcodeDetector?: DetectorMaker }).BarcodeDetector
  if (!Maker) return null
  try {
    const known = await Maker.getSupportedFormats()
    const formats = ["data_matrix", "qr_code", "ean_13", "ean_8", "upc_a", "code_128", "itf"].filter((f) => known.includes(f))
    if (!formats.includes("ean_13")) return null
    const detector = new Maker({ formats })

    return async (video) => {
      const { videoWidth: w, videoHeight: h, clientWidth: cw, clientHeight: ch } = video
      const zoom = Math.max(cw / w, ch / h)
      // Only what the screen shows: a box beside it is not the one being scanned.
      const shown = ({ boundingBox: b }: Found) => Math.abs(b.x + b.width / 2 - w / 2) * zoom <= cw / 2 && Math.abs(b.y + b.height / 2 - h / 2) * zoom <= ch / 2
      return (await detector.detect(video)).filter(shown).map((r) => ({ text: r.rawValue, square: r.format === "data_matrix" || r.format === "qr_code" }))
    }
  } catch {
    return null
  }
}

export async function startCamera(video: HTMLVideoElement, onSeen: (seen: Seen[]) => void): Promise<BoxCamera | CameraProblem> {
  if (!navigator.mediaDevices?.getUserMedia) return "none"

  let stream: MediaStream

  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } })
  } catch (error) {
    const name = (error as { name?: string })?.name
    return name === "NotAllowedError" ? "denied" : name === "NotFoundError" ? "none" : "failed"
  }

  const track = stream.getVideoTracks()[0]
  let running = true
  const stop = () => {
    running = false
    stream.getTracks().forEach((t) => t.stop())
    video.srcObject = null
  }

  let readImage: (image: ImageData) => Promise<Seen[]>
  let quick: Awaited<ReturnType<typeof phoneReader>>

  try {
    video.srcObject = stream
    ;[readImage, quick] = await Promise.all([loadReader(), phoneReader(), video.play()])
  } catch {
    stop()
    return "failed"
  }

  const can = (track.getCapabilities?.() ?? {}) as { torch?: boolean; focusMode?: string[] }
  if (can.focusMode?.includes("continuous")) void track.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] }).catch(() => {})

  const canvas = document.createElement("canvas")
  const context = canvas.getContext("2d", { willReadFrequently: true })

  const look = async () => {
    if (!running) return

    const { videoWidth: w, videoHeight: h } = video

    if (context && w && h && !document.hidden) {
      const first = quick ? await quick(video).catch(() => { quick = null; return [] }) : []
      if (!running) return

      if (first.length) {
        onSeen(first)
        setTimeout(look, PAUSE)
        return
      }

      const side = Math.floor(Math.min(w, h) * PART)
      const size = Math.min(side, MAX_SIDE)
      if (canvas.width !== size) canvas.width = canvas.height = size
      context.drawImage(video, (w - side) / 2, (h - side) / 2, side, side, 0, 0, size, size)

      try {
        const seen = await readImage(context.getImageData(0, 0, size, size))
        if (running) onSeen(seen)
      } catch {
        /* one picture that could not be read: the next one follows */
      }
    }

    setTimeout(look, PAUSE)
  }

  void look()

  return { stop, light: can.torch ? (on) => track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }).catch(() => {}) : null }
}

/** The print on a box is small: the API keeps this many pixels. */
const PHOTO_SIDE = 2400

type Still = { takePhoto: () => Promise<Blob> }

/** The phone's real photo, far sharper than a frame of the film. Only some browsers have it (not iPhones). */
async function still(video: HTMLVideoElement): Promise<ImageBitmap | null> {
  const Maker = (window as unknown as { ImageCapture?: new (track: MediaStreamTrack) => Still }).ImageCapture
  const track = (video.srcObject as MediaStream | null)?.getVideoTracks()[0]
  if (!Maker || !track) return null
  try {
    const late = new Promise<null>((done) => setTimeout(() => done(null), 4000))
    const photo = await Promise.race([new Maker(track).takePhoto(), late])
    return photo && (await createImageBitmap(photo))
  } catch {
    return null
  }
}

/** A photo from the phone's own camera app, made small enough to send. null when it is not a picture. */
export async function shrinkPhoto(file: Blob): Promise<Blob | null> {
  try {
    const image = await createImageBitmap(file)
    return await drawPhoto(image, image.width, image.height, image.width, image.height)
  } catch {
    return null
  }
}

/** The middle of a picture in the shape of the screen, as a JPEG. */
function drawPhoto(from: CanvasImageSource, w: number, h: number, cw: number, ch: number): Promise<Blob | null> {

  const zoom = Math.max(cw / w, ch / h)
  const wide = Math.round(cw / zoom), tall = Math.round(ch / zoom)
  const shrink = Math.min(1, PHOTO_SIDE / Math.max(wide, tall))
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(wide * shrink)
  canvas.height = Math.round(tall * shrink)
  canvas.getContext("2d")?.drawImage(from, (w - wide) / 2, (h - tall) / 2, wide, tall, 0, 0, canvas.width, canvas.height)

  return new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.88))
}

/** One tap on the camera: the sharpest picture this browser gives, cut to about what the screen shows. */
export async function takePhoto(video: HTMLVideoElement): Promise<Blob | null> {
  const { clientWidth: cw, clientHeight: ch } = video
  if (!video.videoWidth || !video.videoHeight || !cw || !ch) return null
  // Kept from the moment of the tap, in case the real photo does not come.
  const frame = await createImageBitmap(video).catch(() => null)
  const best = await still(video)
  const picture = best && frame && best.width * best.height > frame.width * frame.height ? best : (frame ?? best)
  return picture && drawPhoto(picture, picture.width, picture.height, cw, ch)
}

/** A short sound and a buzz, so eyes can stay on the boxes. The sound needs a tap first: the camera button is that tap. */
export function makeBeep(): () => void {
  let audio: AudioContext | null = null
  try {
    audio = new AudioContext()
  } catch {
    /* silent */
  }

  return () => {
    navigator.vibrate?.(60)
    if (!audio) return
    const tone = audio.createOscillator(), volume = audio.createGain()
    tone.frequency.value = 1180
    volume.gain.value = 0.08
    tone.connect(volume).connect(audio.destination)
    tone.start()
    tone.stop(audio.currentTime + 0.09)
  }
}
