// PH-FIX: from the black detail of an alert that says the stock figure is wrong, one button copies the product's name and
// opens the pharmacy's own software. A made-up software on this computer stands in for the real one: no real one was tried.
const http = require('http');
const { chromium } = require('playwright');
const { LAUNCH, APP_URL } = require('./env');
const { signedIn } = require('./auth-mock');
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };
const NAME = 'Crème & Co 5 %';
const now = new Date().toISOString();

(async () => {
  const seen = [];
  const soft = http.createServer((q, r) => { if (!q.url.includes('favicon')) seen.push({ url: new URL(q.url, 'http://x'), referer: q.headers.referer }); r.setHeader('content-type', 'text/html'); r.end('<title>Software</title>ok'); });
  await new Promise((ok) => soft.listen(0, '127.0.0.1', ok));
  const SOFT = `http://127.0.0.1:${soft.address().port}`;
  const b = await chromium.launch(LAUNCH);
  const open = async ({ key = 'health.stock.count_gap', params = [['stock', 6], ['counted', 4], ['gap', 2]], software = null, lang = 'en', theme = 'light', vw = 1440, clipboard = true } = {}) => {
    const ctx = await b.newContext({ viewport: { width: vw, height: vw < 500 ? 844 : 1000 }, locale: lang === 'fr' ? 'fr-FR' : 'en-US', deviceScaleFactor: process.env.E2E_SCALE ? Number(process.env.E2E_SCALE) : 1, permissions: clipboard ? ['clipboard-read', 'clipboard-write'] : [] });
    const p = await ctx.newPage(); p._errors = []; p.on('pageerror', (e) => p._errors.push(e.message));
    const row = { equipment: NAME, sector: 'health', business_type: 'pharmacie', severity: 'CRITICAL', date: now, alert_key: key, message: lang === 'fr' ? 'Le logiciel dit 6, vous avez compté 4.' : 'The software says 6, you counted 4.' };
    const send = (r, body) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    await p.route(/\/alerts(\?|$)/, (r) => send(r, [{ ...row, id: 'a', risk_score: 70, params }]));
    await p.route(/\/recommendations/, (r) => send(r, { recommendations: [{ ...row, recommended_action: lang === 'fr' ? 'Corrigez le chiffre dans votre logiciel.' : 'Correct the figure in your software.', action_category: 'stock', confidence: 0.8 }] }));
    await p.route(/\/(contractors|assignments)/, (r) => send(r, { contractors: [], assignments: [] }));
    const store = { sentria_onboarded: '1', sentria_sector: 'health', sentria_sectors: '["health"]', sentria_business_type: 'pharmacie', sentria_language: lang, sentria_company_name: 'Acme', sentria_theme: theme, ...(software && { sentria_software: software }) };
    await p.addInitScript(([s, broken]) => { if (broken) Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } }); if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.clear(); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); } }, [store, !clipboard]);
    await signedIn(p); await p.goto(APP_URL, { waitUntil: 'networkidle' });
    await p.locator('tbody tr').first().click(); await p.locator('[data-alert-detail]').waitFor();
    return p;
  };
  const id = (p, name) => p.locator('[data-alert-detail]').getByTestId(name);
  const kept = (p) => p.evaluate(() => localStorage.getItem('sentria_software'));
  const clip = (p) => p.evaluate(() => navigator.clipboard.readText());
  const newTab = async (p, act) => { const [t] = await Promise.all([p.context().waitForEvent('page'), act()]); await t.waitForLoadState(); return t; };

  console.log('== the first time');
  let p = await open();
  pass(await p.locator('[data-alert-action] [data-testid=software-open]').count() === 1, 'the button sits in "Do this now", in the black box');
  await id(p, 'software-open').click(); await id(p, 'software-address').waitFor();
  pass(await clip(p) === NAME, 'the name is copied before the address is asked for');
  await id(p, 'software-address').fill('javascript:alert(1)'); await id(p, 'software-save').click();
  pass(await id(p, 'software-bad').count() === 1 && await kept(p) === null, 'what is no address is refused');
  await id(p, 'software-address').fill(`${SOFT}/stock?${new URLSearchParams({ session: 'secret', q: NAME })}`);
  let t = await newTab(p, () => id(p, 'software-save').click());
  pass(await kept(p) === `${SOFT}/stock?q={product}`, 'the session in the address is not kept: ' + await kept(p));
  pass(seen.at(-1).url.pathname === '/stock' && seen.at(-1).url.searchParams.get('q') === NAME, 'the software opens on the product: ' + seen.at(-1).url.search);
  await t.close(); await p.bringToFront(); await p.evaluate(() => navigator.clipboard.writeText('old'));

  console.log('== every other time');
  t = await newTab(p, () => id(p, 'software-open').click());
  pass(seen.length === 2 && seen[1].url.searchParams.get('q') === NAME && !seen[1].referer && await t.evaluate(() => window.opener === null), 'one click, a new tab, on the product; the software learns nothing about SentrIA');
  await p.bringToFront();
  pass(await clip(p) === NAME && /Name copied\. Find this product in your software and type 4\./.test(await id(p, 'software-said').innerText()), 'the name is copied and the figure to type is said');
  await id(p, 'software-change').click(); await id(p, 'software-none').click();
  pass(await kept(p) === 'none' && /Copy the product name/.test(await id(p, 'software-open').innerText()), 'a software with no address: the button copies the name');
  const pages = p.context().pages().length; await id(p, 'software-open').click(); await p.waitForTimeout(300);
  pass(p.context().pages().length === pages && !p._errors.length, 'and opens nothing ' + p._errors.join('|'));
  await p.context().close();

  console.log('== the other cases');
  p = await open({ software: `${SOFT}/stock` }); t = await newTab(p, () => id(p, 'software-open').click());
  pass(seen.at(-1).url.href === 'http://x/stock', 'an address with no search opens as it is'); await p.context().close();
  p = await open({ key: 'health.stock.negative', params: [['stock', -2], ['below', 2]], software: `${SOFT}/stock` }); await newTab(p, () => id(p, 'software-open').click()); await p.bringToFront();
  pass(/Count the boxes, then type the right number/.test(await id(p, 'software-said').innerText()), 'below zero: count first, no figure is made up'); await p.context().close();
  p = await open({ software: `${SOFT}/stock`, clipboard: false }); await newTab(p, () => id(p, 'software-open').click()); await p.bringToFront();
  pass(/could not be copied: type it/.test(await id(p, 'software-said').innerText()), 'a copy that fails says so'); await p.context().close();
  p = await open({ software: 'javascript:alert(1)' });
  pass(await p.locator('[data-testid=software-open][href]').count() === 0, 'a bad address in the store is no link'); await p.context().close();
  p = await open({ key: 'health.stock.critical_low', params: [['stock', 5]] });
  pass(await id(p, 'software-fix').count() === 0, 'an alert about ordering has no such button'); await p.context().close();

  console.log('== the full recommendation, and Tracking');
  for (const [name, set] of [['', {}], ['-390-dark', { vw: 390, theme: 'dark' }]]) {
    p = await open({ software: `${SOFT}/stock?q={product}`, ...set });
    await p.locator('[data-alert-detail]').getByRole('button', { name: 'See the recommendation' }).click();
    const popup = p.locator('[data-popup-action]'); t = await newTab(p, () => popup.getByTestId('software-open').click()); await t.close(); await p.bringToFront();
    pass(seen.at(-1).url.searchParams.get('q') === NAME && /and type 4\./.test(await popup.getByTestId('software-said').innerText()), `the full recommendation${name}: opens the product, says 4`);
    await p.waitForTimeout(400); await p.screenshot({ path: `softwarefix-popup${name}.png` }); await p.keyboard.press('Escape');
    await p.evaluate(() => document.querySelector('[data-nav="tracking"]').click());
    await p.getByRole('button', { name: `Priority detail for ${NAME}` }).locator('visible=true').first().click(); await p.locator('#priority-detail-title').waitFor();
    const card = p.locator('[aria-labelledby=priority-detail-title]'); t = await newTab(p, () => card.getByTestId('software-open').click()); await t.close(); await p.bringToFront();
    pass(seen.at(-1).url.searchParams.get('q') === NAME && /software and correct the number\./.test(await card.getByTestId('software-said').innerText()), `Tracking${name}: opens the product, and makes up no figure`);
    await p.waitForTimeout(400); await p.screenshot({ path: `softwarefix-tracking${name}.png` });
    pass(await card.evaluate((el) => el.scrollWidth <= el.clientWidth) && !p._errors.length, 'nothing sticks out'); await p.context().close();
  }

  console.log('== French, dark, a phone');
  for (const [name, set] of [['fr', { lang: 'fr' }], ['dark', { lang: 'fr', theme: 'dark' }], ['390', { lang: 'fr', vw: 390 }], ['390-dark', { lang: 'fr', vw: 390, theme: 'dark' }]]) {
    p = await open(set); const box = p.locator('[data-alert-detail]');
    await box.screenshot({ path: `softwarefix-${name}.png` });
    await id(p, 'software-open').click(); await id(p, 'software-address').waitFor(); await box.screenshot({ path: `softwarefix-${name}-ask.png` });
    const words = await id(p, 'software-fix').innerText();
    await id(p, 'software-none').click(); await id(p, 'software-said').waitFor(); await box.screenshot({ path: `softwarefix-${name}-said.png` });
    const out = await box.evaluate((el) => el.scrollWidth - el.clientWidth);
    pass(out <= 0 && !p._errors.length && /Une seule fois/.test(words) && /Nom copié\. Cherchez ce produit dans votre logiciel et tapez 4\./.test(await id(p, 'software-said').innerText()), `${name}: in French, nothing sticks out`);
    await p.context().close();
  }
  await b.close(); soft.close();
  console.log(fails ? `\n${fails} FAILED` : '\nAll passed.');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message.slice(0, 900)); process.exit(1); });
