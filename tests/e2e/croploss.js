// F-AGRIN-5: the crop loss log on a farm dashboard. The log reads "Crop loss log", adds up losses by why they
// happened, lists each crop with its store and harvest date, works out how long a crop keeps as the farmer types,
// and sends the crop fields signed in; before migration 033 a crop entry says the log is not available; French,
// dark, phone.
const { chromium } = require('playwright');
const path = require('path');
const { LAUNCH, APP_URL } = require('./env');
const { signedIn } = require('./auth-mock');
const SHOTS = path.join(__dirname, 'shots');
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };
const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const day = n => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const CROPS = [{ crop: 'maize', max_days: 180 }, { crop: 'groundnut', max_days: 180 }, { crop: 'cashew', max_days: 150 }];
const ROWS = () => [
  { id: 'c1', product: 'cashew', batch: '', qty: 400, value: 180000, currency: 'XOF', method: 'pit', disposed_on: day(3), note: '', reason: 'rot', harvested_on: '2026-03-02', keeps_until: '2026-07-30', store: 'Store B' },
  { id: 'c2', product: 'maize', batch: '', qty: 250, value: 62500, currency: 'XOF', method: 'burn', disposed_on: day(9), note: '', reason: 'pests', harvested_on: '2026-09-14', keeps_until: '2027-03-13', store: 'Store A' },
  { id: 'c3', product: 'groundnut', batch: '', qty: 80, value: 36000, currency: 'XOF', method: 'pit', disposed_on: day(20), note: '', reason: 'rot', harvested_on: '2026-10-01', keeps_until: '2027-03-30', store: 'Store B' },
];
const DIAGNOSIS = {
  entries: { c1: { timing: 'early', days: 61 }, c2: { timing: 'late', days: 40 }, c3: { timing: 'near_limit', days: 3 } },
  repeats: [{ kind: 'store', store: 'Store B', reason: 'rot', count: 2, value: 216000, days: 90 }],
};
const summary = rows => ({ count: rows.length, total_value: rows.reduce((a, r) => a + r.value, 0), last_30_days_value: rows.reduce((a, r) => a + r.value, 0), pit_share: 0, by_method: {} });

(async () => {
  const browser = await chromium.launch(LAUNCH);
  const open = async ({ lang = 'en', theme = 'light', vw = 1440, migrated = true } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: vw, height: vw < 500 ? 3600 : 2000 } });
    const p = await ctx.newPage(); p._errors = []; p._calls = []; p.on('pageerror', e => p._errors.push(e.message));
    let rows = ROWS();
    await p.route(/onrender\.com\//, r => {
      const req = r.request(), u = new URL(req.url()), m = req.method();
      if (u.pathname === '/disposals' && m === 'GET') return json(r, { disposals: rows, summary: summary(rows), methods: ['pit', 'burn', 'return', 'donation', 'other'], reasons: ['rot', 'pests', 'weather', 'theft', 'other'], crops: CROPS, diagnosis: DIAGNOSIS, persisted: true });
      if (u.pathname === '/disposals' && m === 'POST') {
        const b = JSON.parse(req.postData()); p._calls.push({ b, auth: req.headers()['authorization'] });
        if (!migrated) return json(r, { success: false, error_code: 'crop_loss_unavailable' }, 503);
        rows = [{ id: 'n' + rows.length, note: '', keeps_until: null, ...b }, ...rows]; return json(r, { disposal: rows[0] }, 201);
      }
      return json(r, u.pathname === '/alerts' ? [] : { recommendations: [], assignments: [], contractors: [] });
    });
    await p.addInitScript(ls => { if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.clear(); for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v); } },
      { sentria_onboarded: 'true', sentria_company_name: 'Acme', sentria_sector: 'agriculture', sentria_sectors: '["agriculture"]', sentria_business_type: 'exploitation-agricole', sentria_language: lang, sentria_theme: theme, sentria_currency: 'XOF' });
    await signedIn(p, 'u-1', 'a@b.c', { plan: 'pro' });
    await p.goto(APP_URL, { waitUntil: 'networkidle' }); await p.waitForTimeout(2000);
    return { p, ctx };
  };
  const log = p => p.getByTestId('disposal-log');

  console.log('== the farm log');
  { const { p, ctx } = await open();
    pass(await log(p).count() === 1, 'a farm has the log on its dashboard');
    await log(p).scrollIntoViewIfNeeded();
    const t = await log(p).innerText();
    pass(/Crop loss log/.test(t), 'it is called Crop loss log');
    const cause = await p.getByTestId('crop-main-cause').innerText();
    pass(/Rot 78 %/.test(cause) && /Pests 22 %/.test(cause), 'main cause by value: rot 78 %, pests 22 %: ' + cause.replace(/\s+/g, ' '));
    pass(/78 % of losses: rot\. Sell or process the oldest harvest first/.test(await p.getByTestId('disposal-advice').innerText()), 'advice speaks of the main cause');
    const first = await p.getByTestId('disposal-row').first().innerText();
    pass(/Raw cashew · Store B · 400 kg · harvested 2 Mar 2026/.test(first) && /Rot/.test(first), 'a row names the crop, store, kilos, harvest date and why: ' + first.replace(/\s+/g, ' '));
    pass(await p.getByTestId('crop-reason-tag').count() === 3, 'each entry has its reason tag');
    const timing = await p.getByTestId('crop-timing').allInnerTexts();
    pass(timing[0] === 'Rotted 2 months before its limit: check the store for damp, heat and leaks.', 'an early rot points at the store: ' + timing[0]);
    pass(timing[1] === 'Kept 40 days past its limit: sell or process sooner.', 'a late loss says sell sooner: ' + timing[1]);
    pass(timing[2] === 'Lost at its limit: sell a little earlier next time.', 'a loss at the limit: ' + timing[2]);
    const rep = await p.getByTestId('crop-repeats').innerText();
    pass(/Losses that repeat · last 90 days/i.test(rep) && /Store B: rot 2 times, 216,000 F CFA lost\. Check the roof, the floor and the airflow\./.test(rep.replace(/\s+/g, ' ')), 'a repeat in Store B is named with its fix: ' + rep.replace(/\s+/g, ' '));
    pass(/Choose the crop and harvest date/.test(await p.getByTestId('crop-keeps-until').innerText()), 'before a crop is picked the form says what it needs');
    await p.getByTestId('disposal-log').screenshot({ path: path.join(SHOTS, 'croploss-light.png') });
    await p.getByTestId('crop-name').selectOption('cashew');
    await p.getByTestId('crop-harvested').fill('2026-03-02');
    pass(/Keeps until 30 Jul 2026: 150 days in store for raw cashew/.test(await p.getByTestId('crop-keeps-until').innerText()), 'it works out how long the crop keeps: ' + (await p.getByTestId('crop-keeps-until').innerText()));
    const lostOn = p.getByTestId('crop-lost-on');
    pass(await lostOn.inputValue() === new Date().toISOString().slice(0, 10), 'the date lost starts at today');
    pass(await lostOn.getAttribute('min') === '2026-03-02' && await lostOn.getAttribute('aria-label') === 'Date lost', 'the date lost cannot come before the harvest');
    await lostOn.fill('2026-07-28');
    pass(await p.getByTestId('crop-harvested').getAttribute('max') === '2026-07-28', 'the harvest cannot come after the date lost');
    await p.getByTestId('crop-store').fill('Store C'); await p.getByTestId('crop-qty').fill('50'); await p.getByTestId('disposal-value').fill('22500');
    await p.getByTestId('crop-reason').selectOption('weather'); await p.getByTestId('disposal-method').selectOption('donation');
    await p.getByTestId('disposal-add').click(); await p.waitForTimeout(700);
    const sent = p._calls[0] && p._calls[0].b;
    pass(sent && sent.product === 'cashew' && sent.reason === 'weather' && sent.harvested_on === '2026-03-02' && sent.store === 'Store C' && sent.qty === 50 && sent.value === 22500 && sent.method === 'donation' && sent.disposed_on === '2026-07-28' && /^Bearer /.test(p._calls[0].auth || ''), 'adding sends the crop fields, signed in: ' + JSON.stringify(sent));
    pass(/Saved/.test(await p.getByTestId('disposal-note').innerText()) && await p.getByTestId('disposal-row').count() === 4, 'a note says saved and the list grows');
    pass(p._errors.length === 0, 'no page errors ' + p._errors.join('|'));
    await ctx.close(); }

  console.log('== before migration 033');
  { const { p, ctx } = await open({ migrated: false });
    await log(p).scrollIntoViewIfNeeded();
    await p.getByTestId('crop-name').selectOption('maize'); await p.getByTestId('crop-harvested').fill('2026-09-14');
    await p.getByTestId('disposal-add').click(); await p.waitForTimeout(700);
    pass(/crop loss log is not available yet/.test(await p.getByTestId('disposal-note').innerText()), 'a crop entry says the log is not available yet');
    await ctx.close(); }

  console.log('== French, dark, phone');
  { const { p, ctx } = await open({ lang: 'fr', theme: 'dark', vw: 390 });
    await log(p).scrollIntoViewIfNeeded();
    const t = await log(p).innerText();
    pass(/Pertes de récolte/.test(t) && /Cause principale/i.test(t) && /Pourriture 78 %/.test(t) && /Noix de cajou brute/.test(t) && /récolté le 2 mars 2026/.test(t), 'French labels, crop names and dates: ' + t.replace(/\s+/g, ' ').slice(0, 300));
    await p.getByTestId('crop-name').selectOption('cashew'); await p.getByTestId('crop-harvested').fill('2026-03-02');
    pass(await p.getByTestId('crop-lost-on').getAttribute('aria-label') === 'Date de la perte' && /Date de la perte/.test(await log(p).innerText()), 'French label for the date lost');
    const rep = (await p.getByTestId('crop-repeats').innerText()).replace(/\s+/g, ' ');
    pass(/Store B\s?: pourriture 2 fois, 216\s?000 F CFA perdus\. Vérifiez le toit, le sol et l'aération\./.test(rep), 'French repeat line: ' + rep);
    pass((await p.getByTestId('crop-timing').first().innerText()).startsWith('Pourri 2 mois avant sa limite'), 'French timing line');
    pass(/Se garde jusqu'au 30 juil\. 2026\u00a0: 150 jours en magasin pour noix de cajou brute/.test(await p.getByTestId('crop-keeps-until').innerText()), 'French keeps-until: ' + (await p.getByTestId('crop-keeps-until').innerText()));
    pass(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scroll at 390 px');
    await p.getByTestId('disposal-log').screenshot({ path: path.join(SHOTS, 'croploss-fr-390.png') });
    await ctx.close(); }

  console.log('== other activities');
  { const ctx = await browser.newContext(); const p = await ctx.newPage();
    await p.route(/onrender\.com\//, r => json(r, r.request().url().includes('/alerts') ? [] : { recommendations: [], assignments: [], contractors: [] }));
    await p.addInitScript(() => { localStorage.clear(); Object.entries({ sentria_onboarded: 'true', sentria_sector: 'health', sentria_sectors: '["health"]', sentria_business_type: 'pharmacie', sentria_language: 'en' }).forEach(([k, v]) => localStorage.setItem(k, v)); });
    await signedIn(p, 'u-1', 'a@b.c', { plan: 'pro' }); await p.goto(APP_URL, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    pass(await p.getByTestId('crop-main-cause').count() === 0 && !/Crop loss log/.test(await p.evaluate(() => document.body.innerText)), 'a pharmacy has no crop loss log');
    await ctx.close(); }

  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
