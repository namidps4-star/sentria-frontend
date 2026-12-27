// SentrIA in a Chrome that has the helper (chrome-helper/): shared by carthelper.js and helperany.js.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');
const { LAUNCH, APP_URL } = require('./env');
const { opener } = require('./order-setup');

/** A copy of the helper that also hears this machine's address, for the test only. */
function folder(allowed = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'helper-'));
  fs.cpSync(path.join(__dirname, '../../chrome-helper'), dir, { recursive: true });
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json')));
  const here = `${new URL(APP_URL).protocol}//${new URL(APP_URL).hostname}/*`;
  manifest.content_scripts[0].matches.push(here); manifest.host_permissions.push(here);
  if (allowed.length) manifest.host_permissions.push(...allowed.map((name) => `https://*.${name}/*`));
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest));
  return dir;
}

/** `allowed`: sites the person said yes to before,
 *  as Chrome's own question cannot be answered here. */
async function helper({ order, sites, lang = 'en', cart, site, allowed = [] }) {
  const dir = folder(allowed);
  const ctx = await chromium.launchPersistentContext('', { ...LAUNCH, channel: 'chromium', headless: true, args: [...(LAUNCH.args ?? []), `--disable-extensions-except=${dir}`, `--load-extension=${dir}`], viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const s = await site(ctx);
  const { p } = await opener({ newContext: async () => ctx })({ names: [], order, sites, lang });
  await p.getByTestId('order-split').click(); await p.waitForTimeout(300);
  return { ctx, s, p, cart: p.locator(`[data-testid=order-cart][aria-label="${cart}"]`), close: async () => { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); } };
}
module.exports = { helper, folder };
