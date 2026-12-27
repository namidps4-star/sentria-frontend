#!/usr/bin/env node
/* Makes the file to upload to the Chrome Web Store from chrome-helper/ (F-ADDON).
 *   node scripts/pack-addon.mjs <folder>
 * The store's copy hears the real app only: the test link is taken out. */
import { execFileSync } from "node:child_process"
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

const APP = "https://app.sentriahq.dev/*"
const out = process.argv[2]
if (!out) {
  console.error("usage: node scripts/pack-addon.mjs <folder>")
  process.exit(2)
}
const dir = mkdtempSync(join(tmpdir(), "addon-"))
try {
  cpSync(new URL("../chrome-helper", import.meta.url), dir, { recursive: true })
  const at = join(dir, "manifest.json")
  const manifest = JSON.parse(readFileSync(at, "utf8"))
  if (!manifest.content_scripts[0].matches.includes(APP)) throw new Error("the first script must be the one for the app")
  manifest.content_scripts[0].matches = [APP]
  // The practice wholesaler (app/practice) is on test links only.
  delete manifest.content_scripts[0].exclude_matches
  manifest.host_permissions = [APP]
  writeFileSync(at, `${JSON.stringify(manifest, null, 2)}\n`)
  mkdirSync(out, { recursive: true })
  const zip = join(resolve(out), `sentria-chrome-store-${manifest.version}.zip`)
  if (existsSync(zip)) rmSync(zip)
  // manifest.json must be at the top of the zip, not in a folder.
  execFileSync("zip", ["-qrX", zip, "."], { cwd: dir })
  console.log(zip)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
