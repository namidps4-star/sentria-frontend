// The Wholesalers tab: a name and a website for each. Checks: the tab (health accounts only), add, save while typing,
// remove and undo, ten at most, an older list with delivery times, bad data, French, dark and a phone.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { LAUNCH, APP_URL } = require('./env');
const { openPage, tab } = require('./open-page');
const { signedIn } = require('./auth-mock');
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };

const ALL = [true, true, true, true, true, true, true];
const BASE = { sentria_onboarded: 'true', sentria_company_name: 'Pharmacie A', sentria_sector: 'health', sentria_sectors: '["health"]', sentria_business_type: 'pharmacie', sentria_timezone: 'gmt' };

(async () => {
  const browser = await chromium.launch(LAUNCH);
  const open = async ({ lang = 'en', theme = 'light', vw = 1440, ls = {}, wholesalers = null, finds = null } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: vw, height: vw < 500 ? 2600 : 1500 }, locale: lang === 'fr' ? 'fr-FR' : 'en-US', timezoneId: 'UTC' });
    const p = await ctx.newPage(); p._errors = []; p.on('pageerror', e => p._errors.push(e.message));
    await p.route(/onrender\.com\//, r => r.fulfill({ status: 200, contentType: 'application/json', body: finds && /\/orders\/sources/.test(r.request().url()) ? JSON.stringify(finds) : /\/recommendations/.test(r.request().url()) ? '{"recommendations":[]}' : /\/alerts/.test(r.request().url()) ? '[]' : '{"assignments":[],"contractors":[]}' }));
    const store = { ...BASE, ...ls, sentria_language: lang, sentria_theme: theme };
    if (wholesalers) store.sentria_wholesalers = JSON.stringify(wholesalers);
    await p.addInitScript(v => { if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.clear(); for (const [k, val] of Object.entries(v)) localStorage.setItem(k, val); } }, store);
    await signedIn(p, 'u-1', 'ama@pharma.test', { plan: 'business' });
    await p.goto(APP_URL); await p.waitForTimeout(2500);
    return { p, ctx };
  };
  const goPage = async (p, label = 'Wholesalers') => {
    if (p.viewportSize().width < 1024) { await p.getByRole('button', { name: /menu/i }).first().click(); await p.waitForTimeout(500); }
    await openPage(p, label); await p.waitForTimeout(1200);
  };
  const rows = p => p.getByTestId('wholesaler-row');
  const names = p => p.getByTestId('wholesaler-name').evaluateAll(els => els.map(e => e.value));
  // Stored per department since each one keeps its own list: this account runs a pharmacy.
  const saved = p => p.evaluate(() => { const v = JSON.parse(localStorage.getItem('sentria_wholesalers') || '[]'); return Array.isArray(v) ? v : (v.pharmacie || []); });
  console.log('== the sidebar item shows for a health account only');
  { const { p, ctx } = await open();
    const row = p.locator('aside nav button', { hasText: /^Orders$/ });
    pass(await row.count() === 1, 'a pharmacy sees Orders in the sidebar, under Operations');
    await row.click(); await p.waitForTimeout(400);
    pass(await tab(p, 'Wholesalers').count() === 1, 'and Wholesalers is a tab behind it');
    await ctx.close(); }
  { const { p, ctx } = await open({ ls: { sentria_sector: 'industry', sentria_sectors: '["industry"]' } });
    pass(await p.locator('aside nav button', { hasText: /^(Orders|Wholesalers)$/ }).count() === 0, 'an industry account does not');
    await ctx.close(); }

  console.log('== add, save, remove');
  { const { p, ctx } = await open();
    await goPage(p);
    pass(/Wholesalers/.test(await p.locator('header').first().innerText()) && await rows(p).count() === 0, 'the page title is Wholesalers, and the list is empty');
    pass(/never asks for your password/.test(await p.getByTestId('wholesalers-card').innerText()), 'it says no password is asked');
    await p.getByTestId('wholesaler-add').click(); await p.waitForTimeout(300);
    pass(await rows(p).count() === 1 && await p.evaluate(() => document.activeElement?.getAttribute('data-testid')) === 'wholesaler-name', 'Add creates one row and puts the cursor in its name');
    await p.keyboard.type('Grossiste Dakar Centre');
    pass((await saved(p))[0].name === 'Grossiste Dakar Centre', 'the name is saved while typing');
    await rows(p).nth(0).getByTestId('wholesaler-site').pressSequentially('dakar.test');
    pass((await saved(p))[0].site === 'https://dakar.test', 'and so is the website');
    for (const n of ['Thiès', 'Sud']) { await p.getByTestId('wholesaler-add').click(); await p.waitForTimeout(150); await p.keyboard.type(n); }
    await p.reload(); await p.waitForTimeout(2500); await goPage(p);
    pass((await names(p)).join('|') === 'Grossiste Dakar Centre|Thiès|Sud' && await rows(p).nth(0).getByTestId('wholesaler-site').inputValue() === 'dakar.test', 'after a reload the list is the same');
    pass(/sentria_wholesalers/.test(fs.readFileSync(path.join(__dirname, '../../lib/account.ts'), 'utf8')), 'the key is in ACCOUNT_KEYS, so it follows the account');
    await rows(p).nth(1).getByTestId('wholesaler-remove').click(); await p.waitForTimeout(200);
    pass(await rows(p).count() === 2 && (await saved(p)).length === 2, 'the bin removes it, and the saved list too');
    await p.getByTestId('wholesaler-undo').click(); await p.waitForTimeout(200);
    pass((await names(p)).join('|') === 'Grossiste Dakar Centre|Thiès|Sud' && (await saved(p)).length === 3, 'Undo puts it back at its place');
    for (let k = 0; k < 7; k++) await p.getByTestId('wholesaler-add').click();
    await p.waitForTimeout(300);
    pass(await rows(p).count() === 10 && await p.getByTestId('wholesaler-add').count() === 0, 'ten rows at most');
    pass(p._errors.length === 0, 'no page errors ' + p._errors.join('|'));
    await ctx.close(); }

  console.log('== a list from before the websites, and bad data');
  { const { p, ctx } = await open({ wholesalers: [{ id: 'a', name: 'Alpha', cutoff: 720, before: 0, after: 2, days: ALL, km: 7.5 }, { id: 'b', name: 'Beta', cutoff: 'x', before: 99, days: [true], site: 'javascript:alert(1)' }, 'junk', null] });
    await goPage(p);
    pass((await names(p)).join('|') === 'Alpha|Beta' && await p.getByTestId('wholesaler-open').count() === 0, 'two usable rows out of four, and a stored bad link is not a link');
    await rows(p).nth(0).getByTestId('wholesaler-site').fill('alpha.test'); await p.waitForTimeout(200);
    const a = (await saved(p))[0];
    pass(a.site === 'https://alpha.test' && a.cutoff === 720 && a.after === 2 && a.km === 7.5, 'the delivery times typed before are kept, not shown');
    await ctx.close(); }
  { const { p, ctx } = await open({ wholesalers: 'not an array' });
    await goPage(p);
    pass(await rows(p).count() === 0 && await p.getByTestId('wholesaler-add').isVisible() && p._errors.length === 0, 'stored text that is not a list shows an empty list');
    await ctx.close(); }

  console.log('== what was found at each');
  const find = (product, has, on) => ({ product, has, on });
  const FINDS = { persisted: true, wholesalers: { 'dakar centre': { found: 18, items: [find('Amoxicillin 250 mg', true, '2026-12-24'), find('Zinc 20 mg', false, '2026-12-24'), ...['Paracetamol 500 mg', 'Rehydration salts', 'Eye drops 10 ml', 'Cough syrup 125 ml'].map(x => find(x, true, '2026-12-18'))] } } };
  const THREE = [{ id: 'a', name: 'Dakar Centre', site: 'https://dakar.test' }, { id: 'b', name: 'GAPOB', site: 'https://gapob.test' }, { id: 'c', name: 'Sud', site: null }];
  { const { p, ctx } = await open({ wholesalers: THREE, finds: FINDS });
    await goPage(p);
    const first = rows(p).nth(0), third = rows(p).nth(2), found = await p.getByTestId('wholesaler-found').allInnerTexts();
    pass(found.join() === '18,0,0' && await first.getByTestId('wholesaler-find').count() === 4, 'the number found at each, and the last four: ' + found.join());
    pass(/Found 24 December/.test(await first.innerText()) && /Not found 24 December/.test(await first.innerText()), 'with the day, found or not');
    await first.getByTestId('wholesaler-all').click(); pass(await first.getByTestId('wholesaler-find').count() === 6, 'See all shows the others');
    pass(/\(1\) first/.test(await first.innerText()) && /\(3\) after GAPOB/.test(await third.innerText()), 'its place in the list is said');
    pass(await first.getByTestId('wholesaler-open').getAttribute('href') === 'https://dakar.test/' || await first.getByTestId('wholesaler-open').getAttribute('href') === 'https://dakar.test', 'Open goes to the site');
    await third.getByTestId('wholesaler-addsite').click(); pass(await third.getByTestId('wholesaler-site').evaluate(e => e === document.activeElement), 'without a site, the button leads to the field');
    await p.screenshot({ path: 'wholesalers-found.png' });
    await rows(p).nth(1).getByTestId('wholesaler-up').click(); await p.waitForTimeout(200);
    pass((await names(p)).join() === 'GAPOB,Dakar Centre,Sud' && (await p.getByTestId('wholesaler-found').allInnerTexts()).join() === '0,18,0', 'moved earlier, each keeps what was found there');
    await ctx.close(); }
  for (const [say, finds] of [['the API does not answer', null], ['the table is not there yet', { persisted: false, wholesalers: {} }]]) { const { p, ctx } = await open({ wholesalers: THREE, finds });
    await goPage(p); pass(await rows(p).count() === 3 && await p.getByTestId('wholesaler-found').count() === 0 && !p._errors.length, `${say}: no number, never a zero`); await ctx.close(); }

  console.log('== French, dark, a phone');
  const TWO = [{ id: 'a', name: 'Dakar Centre', site: 'https://dakar.test' }, { id: 'b', name: 'Pharma Distribution Thiès', site: null }];
  { const { p, ctx } = await open({ lang: 'fr', theme: 'dark', wholesalers: THREE, finds: FINDS });
    await goPage(p, 'Grossistes');
    const text = await p.getByTestId('wholesalers-card').innerText();
    pass(/Ajouter un grossiste/.test(text) && /Site web/.test(text) && /mot de passe/.test(text) && !/\b(Website|Name|Open|Add)\b/.test(text), 'the page is in French');
    await p.screenshot({ path: 'wholesalers-dark.png' });
    await ctx.close(); }
  { const { p, ctx } = await open({ vw: 390, wholesalers: TWO, finds: FINDS });
    await goPage(p);
    pass(!(await p.evaluate(() => { const m = document.querySelector('main'); return m.scrollWidth > m.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1; })), 'no sideways scroll on a phone');
    pass(await p.evaluate(() => [...document.querySelectorAll('[data-testid=wholesaler-row] :is(button, a, input:not([type=file]))')].every((b) => b.getBoundingClientRect().height >= 44)), 'every field and button is at least 44 px high');
    await p.screenshot({ path: 'wholesalers-390.png' });
    await ctx.close(); }

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 1 : 0);
})();
