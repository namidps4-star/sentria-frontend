// F-ADDON: a pharmacist gets the Chrome add-on from the store with one button. The button is there only in a build that has
// NEXT_PUBLIC_ADDON_URL: give this suite the same value, else it checks that nothing is offered. Also here: the add-on is
// heard by a page that was open before it, its public page, and the file for the store.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { LAUNCH, APP_URL } = require('./env');
const { folder } = require('./helper-setup');
const { line, opener } = require('./order-setup');
const STORE = process.env.NEXT_PUBLIC_ADDON_URL || '';
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };
const ORDER = [{ ...line('Amoxicilline 500 mg', 0, 14), cip: '8054024' }];
const PLACES = (...names) => JSON.stringify({ pharmacie: names.map((name) => ({ id: name, name, site: name === 'U.B.PHAR' ? 'https://www.ubphar.com' : `https://www.${name.toLowerCase()}.test` })) });
const UB = PLACES('U.B.PHAR', 'GAPOB');
const PHONE = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

(async () => {
  const b = await chromium.launch(LAUNCH);
  const carts = async ({ userAgent, ...set } = {}) => {
    const { p, ctx } = await opener({ newContext: (o) => b.newContext({ ...o, ...(userAgent ? { userAgent } : {}) }) })({ order: ORDER, sites: UB, ...set });
    await p.getByTestId('order-split').click(); await p.waitForTimeout(300);
    return { p, ctx, offer: p.getByTestId('addon-offer') };
  };

  const runs = [
    async () => { // the offer
      const { p, ctx, offer } = await carts();
      if (!STORE) { pass(await offer.count() === 0 && /not in this browser/.test(await p.getByTestId('addon-none').innerText()) && /saves an order file/.test(await p.getByTestId('addon-none').innerText()), 'no page in the store yet: it says the extension is not here, and that a file is saved'); await p.screenshot({ path: 'addon-none.png' }); return ctx.close(); }
      const button = p.getByTestId('addon-install');
      pass(/Install the Chrome extension/.test(await button.innerText()) && await button.getAttribute('href') === STORE, 'the button says an extension is installed, and opens its page in the store');
      await p.screenshot({ path: 'addon-offer.png' });
      // This Chromium closes at the store's address: the click counts, the page is not opened.
      await p.evaluate(() => addEventListener('click', (e) => e.preventDefault())); await button.click();
      pass(await offer.count() === 1, 'not installed yet: the offer stays');
      await p.evaluate(() => { document.documentElement.dataset.sentriaCart = '1'; }); await p.getByTestId('addon-installed').waitFor();
      pass(await offer.count() === 0 && /installed/.test(await p.getByTestId('addon-installed').innerText()), 'once installed, the open page says so with no reload');
      pass(p._errors.length === 0, 'no error ' + p._errors); await ctx.close(); },
    async () => { // where it would not help
      const phone = await carts({ userAgent: PHONE, vw: 390 }); pass(await phone.offer.count() === 0 && /Chrome on a computer/.test(await phone.p.getByTestId('addon-none').innerText()) && await wide(phone.p), 'a phone is not offered it, and reads that a computer is needed'); await phone.p.screenshot({ path: 'addon-none-390.png' }); await phone.ctx.close();
      const none = await carts({ sites: PLACES('GAPOB', 'Sud') }); pass(await none.offer.count() + await none.p.getByTestId('addon-none').count() === 0, 'nor a pharmacy whose wholesaler takes no file'); await none.ctx.close(); },
    async () => { // another address of the same test version: the add-on cannot hear it
      const link = 'https://sentria-dashboard-xdphrrhej-sentria.vercel.app', ctx0 = { newContext: async (o) => { const c = await b.newContext(o); await c.route(`${link}/**`, async (r) => { const res = await fetch(APP_URL + r.request().url().slice(link.length)); await r.fulfill({ status: res.status, contentType: res.headers.get('content-type') ?? undefined, body: Buffer.from(await res.arrayBuffer()) }); }); return c; } };
      const { p, ctx } = await opener(ctx0)({ order: ORDER, sites: UB, vw: 390, lang: 'fr', theme: 'dark', url: link });
      await p.getByTestId('order-split').click(); const says = p.getByTestId('addon-deaf'); await says.waitFor();
      pass(/ne marche pas/.test(await says.innerText()) && await p.getByTestId('addon-home').getAttribute('href') === 'https://sentria-dashboard-git-newfeat-sentria.vercel.app/' && await p.getByTestId('addon-none').count() === 0 && await wide(p), 'at another test address it says so, with a link to the right one'); await p.screenshot({ path: 'addon-deaf.png' }); await ctx.close(); },
    async () => { // one wholesaler: no carts, the same offer in the black box
      const { p, ctx } = await opener(b)({ order: ORDER, sites: PLACES('U.B.PHAR') }); const box = p.getByTestId('order-basket');
      if (!STORE) { pass(/saves an order file/.test(await box.getByTestId('addon-none').innerText()), 'with one wholesaler the order box says it'); await p.screenshot({ path: 'addon-none-one.png' }); return ctx.close(); }
      pass(await box.getByTestId('addon-install').getAttribute('href') === STORE, 'with one wholesaler the offer is in the order box'); await p.screenshot({ path: 'addon-offer-one.png' });
      await p.evaluate(() => { document.documentElement.dataset.sentriaCart = '1'; }); await box.getByTestId('addon-offer').waitFor({ state: 'detached' });
      pass(/is installed/.test(await box.getByTestId('addon-installed').innerText()), 'on a test link it says that the extension is there'); await ctx.close(); },
    async () => { // French, dark, narrow window
      if (!STORE) return;
      const { p, ctx, offer } = await carts({ lang: 'fr', theme: 'dark', vw: 390 }); await offer.scrollIntoViewIfNeeded();
      pass(/Installer l'extension Chrome/.test(await offer.innerText()) && await wide(p), 'French, dark and 390 px: it fits'); await p.screenshot({ path: 'addon-offer-fr-dark-390.png' });
      const [page] = await Promise.all([ctx.waitForEvent('page'), p.getByTestId('addon-keeps').click()]); await page.waitForLoadState();
      pass(/lang=fr/.test(page.url()) && /Ce qu'elle garde/.test(await page.locator('main').innerText()), '"What it keeps" opens the page in the same language'); await ctx.close(); },
    async () => { // the public page
      const ctx = await b.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); await p.goto(`${APP_URL}/addon?lang=en`);
      const says = await p.locator('main').innerText();
      pass(['What it keeps', 'Limited Use', 'does not read what you type', 'Sentria HQ'].every((w) => says.includes(w)) && !/[éèà]/.test(says.replace('Lire en français', '')) && await wide(p), 'the public page is there in English, with no sign-in and no script');
      await p.screenshot({ path: 'addon-page-en-390.png', fullPage: true }); await p.goto(`${APP_URL}/addon`);
      pass(/Où cela va/.test(await p.locator('main').innerText()), 'and in French by default'); await ctx.close(); },
    async () => { // installed, then updated, while the page is open
      const dir = folder(); const ctx = await chromium.launchPersistentContext('', { ...LAUNCH, channel: 'chromium', headless: true, ignoreDefaultArgs: ['--disable-extensions'], args: [...(LAUNCH.args ?? []), '--enable-unsafe-extension-debugging'], viewport: { width: 1440, height: 900 } });
      await ctx.route(/ubphar\.com\//, (r) => r.fulfill({ contentType: 'text/html', body: '<h1>site</h1>' }));
      const { p } = await opener({ newContext: async () => ctx })({ order: ORDER, sites: UB }); await p.getByTestId('order-split').click(); await p.waitForTimeout(300);
      const chrome_ = await ctx.browser().newBrowserCDPSession(); const there = () => p.evaluate(() => document.documentElement.dataset.sentriaCart === '1');
      const install = async () => { const [worker] = await Promise.all([ctx.waitForEvent('serviceworker'), chrome_.send('Extensions.loadUnpacked', { path: dir })]); return worker; };
      const none = !(await there()); let worker = await install(); await p.waitForFunction(() => document.documentElement.dataset.sentriaCart === '1', null, { timeout: 8000 });
      pass(none && await p.getByTestId('addon-installed').isVisible(), 'installed: the page that was open hears it, with no reload');
      await worker.evaluate(() => chrome.storage.local.set({ 'order:old.test': { at: Date.now() - 31 * 60_000 }, 'order:new.test': { at: Date.now() }, 'place:old.test': { url: 'x' } }));
      await p.evaluate(() => { delete document.documentElement.dataset.sentriaCart; }); worker = await install(); await p.waitForFunction(() => document.documentElement.dataset.sentriaCart === '1', null, { timeout: 8000 });
      pass(true, 'updated: the open page hears the new one'); await p.waitForTimeout(400); const after = await worker.evaluate(() => chrome.storage.local.get(null));
      pass(!after['order:old.test'] && after['order:new.test'] && after['place:old.test'], 'an order older than 30 minutes is erased, the rest stays');
      await worker.evaluate(() => { globalThis.heard = 0; chrome.runtime.onMessage.addListener((m) => { if (m.type === 'order') globalThis.heard += 1; }); });
      const [tab] = await Promise.all([ctx.waitForEvent('page'), p.locator('[data-testid=order-cart][aria-label="U.B.PHAR"]').getByTestId('cart-order').click()]); await p.waitForTimeout(700);
      const seen = await worker.evaluate(() => globalThis.heard); const now = await worker.evaluate(() => chrome.storage.local.get(null));
      pass(seen === 1 && ('order:ubphar.com' in now || 'sent:ubphar.com' in now), 'the next order is taken, once (' + seen + ')');
      pass(p._errors.length === 0, 'no error ' + p._errors); await tab.close(); await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); },
    async () => { // the file for the store
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pack-'));
      const zip = execFileSync(process.execPath, [path.join(__dirname, '../../scripts/pack-addon.mjs'), dir], { encoding: 'utf8' }).trim();
      const list = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n'); const text = execFileSync('unzip', ['-p', zip], { encoding: 'latin1' });
      const m = JSON.parse(execFileSync('unzip', ['-p', zip, 'manifest.json'], { encoding: 'utf8' }));
      const words = ['fr', 'en'].map((l) => JSON.parse(execFileSync('unzip', ['-p', zip, `_locales/${l}/messages.json`], { encoding: 'utf8' })));
      pass(list.includes('manifest.json') && !/vercel|localhost/.test(text) && m.host_permissions.join() === 'https://app.sentriahq.dev/*' && m.content_scripts[0].matches.join() === 'https://app.sentriahq.dev/*', 'the file for the store hears the real app only');
      pass(words.every((w) => w.name.message.length <= 75 && w.what.message.length <= 132), 'its name and its line fit the store');
      fs.rmSync(dir, { recursive: true, force: true }); },
  ];
  await Promise.all(runs.map((run) => run().catch((e) => pass(false, e.message.slice(0, 600)))));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nAll good');
  process.exit(fails ? 1 : 0);
})();
