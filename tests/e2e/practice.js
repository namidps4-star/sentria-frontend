// F-PRACTICE: the example order goes to a made-up wholesaler's site on the same test link, by the Chrome add-on or by hand.
// The app is served here under the real test link's address, as the add-on and the page both go by it.
const LOCAL = process.env.E2E_URL || 'http://localhost:3000';
const LINK = 'https://sentria-dashboard-git-newfeat-sentria.vercel.app';
process.env.E2E_URL = LINK;
const fs = require('fs');
const http = require('http');
const { chromium } = require('playwright');
const { LAUNCH } = require('./env');
const { folder } = require('./helper-setup');
const { opener } = require('./order-setup');
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };
const note = (page) => page.locator('#sentria-note section');
const rows = (page) => page.getByTestId('practice-line').evaluateAll((all) => all.map((row) => [...row.children].slice(1).map((c) => c.textContent).join(' x')));
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const serve = (ctx) => ctx.route(`${LINK}/**`, async (r) => { const res = await fetch(LOCAL + r.request().url().slice(LINK.length)); await r.fulfill({ status: res.status, contentType: res.headers.get('content-type') ?? undefined, body: Buffer.from(await res.arrayBuffer()) }); });
/** Whether an address shows the practice site. The app answers 200 to a page it does not have (its loading screen goes first), so the page is read. */
const shows = (host, path) => new Promise((ok, no) => http.get(new URL(path, LOCAL), { headers: { host } }, (res) => { let text = ''; res.on('data', (d) => { text += d; }); res.on('end', () => ok(/data-testid="practice"|Grossiste A/.test(text))); }).on('error', no));

/** The example order, cut into carts. `withAddon`: the add-on is there. */
async function start({ withAddon = false, ...set } = {}) {
  const dir = withAddon ? folder(['sentria-dashboard-git-newfeat-sentria.vercel.app']) : null;
  const b = withAddon ? null : await chromium.launch(LAUNCH);
  const make = withAddon
    ? () => chromium.launchPersistentContext('', { ...LAUNCH, channel: 'chromium', headless: true, args: [...(LAUNCH.args ?? []), `--disable-extensions-except=${dir}`, `--load-extension=${dir}`], viewport: { width: 1440, height: 900 }, acceptDownloads: true })
    : (o) => b.newContext(o);
  const { p, ctx } = await opener({ newContext: async (o) => { const c = await make(o); await serve(c); return c; } })(set);
  await p.getByRole('button', { name: set.lang === 'fr' ? 'Exemple : commande' : 'Example: order list' }).click(); await p.waitForTimeout(400);
  await p.getByTestId('order-split').click(); await p.waitForTimeout(300);
  const cart = p.getByTestId('order-cart').first();
  const order = async () => (await Promise.all([ctx.waitForEvent('page'), cart.getByTestId('cart-order').click()]))[0];
  return { p, ctx, cart, order, close: async () => { await ctx.close(); await b?.close(); if (dir) fs.rmSync(dir, { recursive: true, force: true }); } };
}

const runs = [
  async () => { // with the add-on: shown once, then by itself
    const t = await start({ withAddon: true }); const tab = await t.order(); await note(tab).waitFor();
    pass(new URL(tab.url()).pathname === '/practice' && /press its button/.test(await note(tab).innerText()), 'Order opens the practice site, and the add-on asks to be shown where');
    await tab.getByTestId('practice-import').click(); await note(tab).waitFor(); await tab.getByTestId('practice-pick').click();
    await tab.waitForURL('**/practice/cart*'); await tab.getByTestId('practice-line').first().waitFor(); await note(tab).waitFor();
    pass((await rows(tab)).join('|') === 'Amoxicillin 250 mg x16|Paracetamol 500 mg x15', 'the practice cart is filled: ' + (await rows(tab)).join('|'));
    pass(/Rehydration salts/.test(await note(tab).innerText()), 'the product with no code is named'); await tab.waitForTimeout(300); await tab.screenshot({ path: 'practice-cart.png' });
    await tab.getByTestId('practice-send').click(); pass(/Nothing was ordered/.test(await tab.getByTestId('practice-sent').innerText()), 'sending it orders nothing, and says so'); await tab.close();
    await t.p.getByTestId('order-cart').first().getByTestId('cart-reopen').waitFor();

    await t.p.getByRole('button', { name: 'My pharmacy' }).click(); await t.p.getByRole('button', { name: 'Example: order list' }).click(); await t.p.waitForTimeout(400); await t.p.getByTestId('order-split').click();
    const second = await t.order(); await second.waitForURL('**/practice/cart*', { timeout: 15000 }); await second.getByTestId('practice-line').first().waitFor();
    pass((await rows(second)).length === 2, 'the next time the cart fills by itself'); await second.close();
    await t.p.getByTestId('order-cart').first().getByTestId('cart-done').click(); await t.p.waitForTimeout(400);
    pass(t.p._marks.length === 0 && t.p._errors.length === 0, '"I ordered it" saves nothing, no error ' + t.p._errors); await t.close(); },

  async () => { // SentrIA and the practice site are one address: the right tab, and no note on SentrIA
    const t = await start({ withAddon: true }); const worker = t.ctx.serviceWorkers()[0]; const id = new URL(worker.url()).host; const site = new URL(LINK).host;
    const tab = await t.order(); await note(tab).waitFor(); const other = await t.ctx.newPage(); await other.goto(LINK); await other.waitForTimeout(1500);
    pass(await note(other).count() === 0, 'an order that waits puts no note on SentrIA itself'); await other.close();
    const [ask] = await Promise.all([t.ctx.waitForEvent('page'), worker.evaluate((s) => chrome.tabs.create({ url: `allow.html?site=${s}` }), site)]); await ask.waitForURL(`chrome-extension://${id}/**`); await ask.locator('#yes', { hasText: 'Allow' }).waitFor();
    let reloaded = ''; t.p.on('load', () => { reloaded += 'app '; }); tab.on('load', () => { reloaded += 'site '; });
    await Promise.all([ask.waitForEvent('close'), tab.waitForEvent('load', { timeout: 15000 }), ask.locator('#yes').click()]); await tab.waitForTimeout(500);
    pass(reloaded === 'site ', 'after "Allow" the wholesaler\'s tab goes on, not the SentrIA one: ' + reloaded); await t.close(); },

  async () => { // by hand, French, a phone, dark SentrIA
    const t = await start({ lang: 'fr', theme: 'dark', vw: 390 }); const [saved, tab] = await Promise.all([t.p.waitForEvent('download'), t.order()]); const file = await saved.path(); await tab.waitForLoadState();
    pass(/Rien n'est commandé/.test(await tab.getByTestId('practice').innerText()) && await wide(tab), 'French on a phone: it says nothing is ordered, and fits'); await tab.screenshot({ path: 'practice-home-fr-390.png' });
    await tab.getByTestId('practice-import').click(); const field = tab.locator('[name=orderfile]'); await field.waitFor({ state: 'attached' });
    await field.setInputFiles({ name: 'x.csv', mimeType: 'text/csv', buffer: Buffer.from('a;b;c') }); await tab.getByTestId('practice-bad').waitFor({ timeout: 5000 }); pass(true, 'a file with no product is refused');
    await field.setInputFiles(file); await tab.waitForURL('**/practice/cart*'); await tab.getByTestId('practice-line').first().waitFor();
    pass((await rows(tab)).length === 2 && await wide(tab), 'without the add-on the saved file works by hand'); await tab.screenshot({ path: 'practice-cart-fr-390.png' }); await t.close(); },

  async () => {
    const [app, link, odd] = await Promise.all([shows('app.sentriahq.dev', '/practice'), shows(new URL(LINK).host, '/practice'), shows(new URL(LINK).host, '/practice/x')]);
    pass(!app && link && !odd, `not on the app's own address (${app}, ${link}, ${odd})`); },
];
(async () => {
  await Promise.all(runs.map((run) => run().catch((e) => pass(false, e.message.slice(0, 600)))));
  console.log(fails ? `\n${fails} FAILED` : '\nAll good');
  process.exit(fails ? 1 : 0);
})();
