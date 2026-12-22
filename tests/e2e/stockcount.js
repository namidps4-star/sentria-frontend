// F-COUNT5: "Count these 5" on the pharmacy dashboard. The software's number shows only after the count; a count that
// differs asks what the software says now; phantom stock only when the count is still lower; a failed save says so and
// loses nothing; earlier counts wait to be typed; absent before migration 036 and for other activities; French, dark, phone.
const { chromium } = require('playwright');
const path = require('path');
const { LAUNCH, APP_URL } = require('./env');
const { signedIn } = require('./auth-mock');
const SHOTS = process.env.E2E_SHOTS || path.join(__dirname, 'shots');
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };
const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const STOCK = { 'DULCOLAX 5MG CPR B/30': [4, 7886], 'ALERGOSONE SOL BUV F/30ML': [6, 2177], 'NASAX 50MCG DOSES FL/100': [4, 3586], 'KETODERM 2% CREME T/15G': [7, 2670], 'ARTELAC CY 1,6MG/ 0,5ML UNIDOS/60': [4, 4603] };
const WHY = [{ reason: 'sold', count: 6 }, { reason: 'loss', count: 3 }];
const OLD = { id: 'old1', product: 'XALATAN 0,005% COLL F/2,5ML', status: 'phantom', software: 3, counted: 1, gap: 2, value: 24746, fixed: false };

(async () => {
  const browser = await chromium.launch(LAUNCH);
  const open = async ({ lang = 'en', theme = 'light', vw = 1440, activity = 'pharmacie', persisted = true, plan = 'pro', reasons = true, waiting = [OLD] } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: vw, height: vw < 500 ? 844 : 1000 } });
    const p = await ctx.newPage(); p._errors = []; p._calls = []; p._down = 0; p._listDown = 0; p.on('pageerror', e => p._errors.push(e.message));
    const done = {}; let toFix = waiting;
    await p.route(/onrender\.com\//, r => {
      const req = r.request(), u = new URL(req.url()), m = req.method();
      if (u.pathname === '/stock-counts' && m === 'GET') {
        if (p._listDown-- > 0) return json(r, { success: false, error_code: 'counts_unavailable' }, 503);
        return json(r, persisted ? { persisted, list_date: '2026-12-22', items: Object.keys(STOCK).map(product => ({ product, result: done[product] || null })), to_fix: toFix, why: WHY } : { persisted: false, items: [], to_fix: [] });
      }
      if (u.pathname === '/stock-counts' && m === 'POST') {
        const b = JSON.parse(req.postData()); p._calls.push({ ...b, auth: req.headers()['authorization'] });
        if (p._down-- > 0) return json(r, { success: false, error_code: 'counts_unavailable' }, 503);
        const [listed, cost] = STOCK[b.product];
        if (b.software === undefined && b.counted !== listed) return json(r, { status: 'ask', listed, same: false, list_date: '2026-12-22' });
        const software = b.software === undefined ? listed : b.software, gap = software - b.counted;
        return json(r, done[b.product] = { id: 'c' + b.product.length, product: b.product, status: gap > 0 ? 'phantom' : gap < 0 ? 'extra' : 'good', software, counted: b.counted, gap: Math.abs(gap), value: gap > 0 ? gap * cost : null, fixed: false, ...(reasons ? { reason: null } : {}) });
      }
      const said = u.pathname.match(/^\/stock-counts\/(.+)\/reason$/);
      if (said) { const b = JSON.parse(req.postData()); p._calls.push({ reason: b.reason, id: said[1] }); const hit = [...toFix, ...Object.values(done)].find(x => x.id === said[1]); hit.reason = b.reason; return json(r, hit); }
      const fix = u.pathname.match(/^\/stock-counts\/(.+)\/fixed$/);
      if (fix) { p._calls.push({ fixed: fix[1] }); const hit = [OLD, ...Object.values(done)].find(x => x.id === fix[1]); toFix = toFix.filter(x => x.id !== fix[1]); return json(r, { ...hit, fixed: true }); }
      return json(r, u.pathname === '/alerts' ? [] : { recommendations: [], assignments: [], contractors: [] });
    });
    await p.addInitScript(ls => { if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.clear(); for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v); } },
      { sentria_onboarded: 'true', sentria_company_name: 'Acme', sentria_sector: 'health', sentria_sectors: '["health"]', sentria_business_type: activity, sentria_language: lang, sentria_theme: theme, sentria_currency: 'XOF' });
    await signedIn(p, 'u-1', 'a@b.c', { plan });
    await p.goto(APP_URL, { waitUntil: 'networkidle' }); await p.waitForTimeout(1800);
    return { p, ctx, card: p.getByTestId('stock-count') };
  };
  const shot = async (card, name) => { await card.scrollIntoViewIfNeeded(); await card.page().waitForTimeout(250); await card.screenshot({ path: path.join(SHOTS, `stockcount-${name}.png`) }); };
  const count = async (p, n) => { await p.getByTestId('count-input').fill(String(n)); await p.getByTestId('count-submit').click(); await p.waitForTimeout(300); };
  const text = async l => (await l.innerText()).replace(/\s+/g, ' ');

  console.log('== a day of counting');
  { const { p, ctx, card } = await open();
    pass(await card.count() === 1 && await p.getByTestId('count-row').count() === 5, 'the pharmacy dashboard lists five products');
    pass(/Count these 5 today/.test(await text(card)), 'it says what to do');
    await shot(card, 'list-light');
    await p.getByTestId('count-start').click(); await p.waitForTimeout(200);
    pass(/Product 1 of 5/.test(await text(card)) && !/Your software|last list/.test(await text(card)), 'the software number is not shown before the count: ' + await text(card));
    pass(await p.getByTestId('count-submit').isDisabled(), 'nothing typed, nothing to send');
    await shot(card, 'count-light');
    p._down = 1; await count(p, 2);
    pass(/This is not saved\. Try again\./.test(await text(card)) && await p.getByTestId('count-input').inputValue() === '2', 'a failed save says so and keeps the number');
    await count(p, 2);
    pass(/Your last list said 4\. You counted 2\./.test(await text(card)) && /What does it say now\?/.test(await text(card)) && !/Phantom/.test(await text(card)), 'a different count asks what the software says now');
    await shot(card, 'ask-light');
    await count(p, 4);
    pass(/Phantom stock/.test(await text(card)) && /Missing: 2, worth 15,772\./.test(await text(card)) && /Why are they missing\?/.test(await text(card)) && !/Do this now/.test(await text(card)), 'still fewer: phantom stock, its worth, and why');
    await shot(card, 'phantom-light');
    await p.getByTestId('why-loss').click(); await p.waitForTimeout(300);
    pass(/Type the loss of 2 in your software/.test(await text(card)), 'thrown away: type the loss');
    await p.getByTestId('count-change').click(); await p.waitForTimeout(200); await p.getByTestId('why-name').click(); await p.waitForTimeout(300);
    pass(/Correct the number of both products/.test(await text(card)), 'the answer can be changed');
    await p.getByTestId('count-change').click(); await p.waitForTimeout(200); await p.getByTestId('why-sold').click(); await p.waitForTimeout(300);
    pass(/Type the missing sale of 2 in your software\./.test(await text(card)) && /must now say 2/.test(await text(card)) && !/money/i.test(await text(card)), 'sold: enter the sale, with no word about the money');
    pass(p._calls.filter(c => c.reason).map(c => c.reason).join() === 'loss,name,sold', 'each answer is sent');
    await shot(card, 'sold-light');
    await p.getByTestId('count-fixed').click(); await p.waitForTimeout(300);
    pass(p._calls.some(c => c.fixed) && /ALERGOSONE/.test(await text(card)), '"I typed it" is sent and the next product comes');
    await count(p, 6);
    pass(/The numbers match/.test(await text(card)), 'the same number is good, with no question');
    await shot(card, 'good-light');
    await p.getByTestId('count-next').click(); await count(p, 3); await count(p, 3);
    pass(/The numbers match/.test(await text(card)) && !/Phantom/.test(await text(card)), 'one was sold since the list: good, not phantom');
    await p.getByTestId('count-next').click(); await count(p, 9); await count(p, 7);
    pass(/2 more than your software says/.test(await text(card)) && !/Phantom/.test(await text(card)), 'more than the software is not phantom');
    await p.getByTestId('count-again').click(); await p.waitForTimeout(200); await count(p, 7);
    pass(/The numbers match/.test(await text(card)), 'a second count replaces the first');
    await p.getByTestId('count-next').click(); await p.waitForTimeout(200);
    await p.getByRole('button', { name: 'One more' }).click(); await p.getByTestId('count-submit').click(); await p.waitForTimeout(300);
    await count(p, -1); pass(/2 more than your software says/.test(await text(card)), 'the software may show less than zero');
    await p.getByTestId('count-later').click(); await p.waitForTimeout(300);
    pass(/Done for today/.test(await text(card)) && /3 of 5 had the right number/.test(await text(card)) && /15,772 at buy price/.test(await text(card)), 'the day adds up: ' + await text(p.getByTestId('count-summary')));
    pass(/Still to type in your software/.test(await text(card)) && /Type 1/.test(await text(p.getByTestId('count-to-fix'))), 'an earlier count still waits to be typed');
    pass(/Why stock goes missing/.test(await text(card)) && /Most often, a sale was not typed in/.test(await text(card)), 'the day ends with the main reason');
    await shot(card, 'done-light');
    await p.getByRole('button', { name: /Done: XALATAN/ }).click(); await p.waitForTimeout(300);
    pass(!/XALATAN/.test(await text(p.getByTestId('count-to-fix'))) && /ARTELAC.*Type 1/.test(await text(p.getByTestId('count-to-fix'))), 'once typed it leaves the list; the one left for later today is there');
    pass(p._calls.filter(c => c.product).every(c => /^Bearer /.test(c.auth || '')), 'every count is sent signed in');
    pass(p._errors.length === 0, 'no page errors ' + p._errors.join('|'));
    await ctx.close(); }

  console.log('== French, dark, phone');
  { const { p, ctx, card } = await open({ lang: 'fr', theme: 'dark', vw: 390 });
    pass(/Comptez ces 5 produits aujourd'hui/.test(await text(card)), 'French title');
    await shot(card, 'list-fr-dark-390');
    await p.getByTestId('count-start').click(); await p.waitForTimeout(200); await shot(card, 'count-fr-dark-390');
    await count(p, 2); await shot(card, 'ask-fr-dark-390'); await count(p, 4);
    pass(/Stock fantôme/.test(await text(card)) && /Il en manque 2, soit 15\s772\./.test(await text(card)) && /Pourquoi manquent-ils\s\?/.test(await text(card)), 'French phantom screen');
    await shot(card, 'phantom-fr-dark-390');
    await p.getByTestId('why-sold').click(); await p.waitForTimeout(300);
    pass(/Saisissez la vente oubliée de 2 dans votre logiciel/.test(await text(card)), 'French steps');
    await shot(card, 'sold-fr-dark-390');
    pass(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scroll at 390 px');
    pass(await card.evaluate(c => [...c.querySelectorAll('button')].every(b => b.getBoundingClientRect().height >= 44)), 'every button is at least 44 px high');
    await ctx.close(); }

  console.log('== where it stays away');
  { const { p, ctx, card } = await open({ persisted: false }); pass(await card.count() === 0, 'nothing before migration 036'); await ctx.close(); }
  { const { p, ctx, card } = await open({ activity: 'laboratoire' }); pass(await card.count() === 0, 'not for a laboratory'); await ctx.close(); }
  { const { p, ctx, card } = await open({ waiting: [{ ...OLD, reason: null }] });
    await p.getByTestId('count-start').click(); await count(p, 2); await count(p, 4); await p.getByTestId('count-later').click(); await p.waitForTimeout(200);
    await p.getByText('Stop for now').click(); await p.waitForTimeout(300);
    const box = p.getByTestId('count-to-fix');
    pass(await p.getByTestId('count-say-why').count() === 2 && !/Type 1/.test(await text(box)), 'a phantom stock with no answer asks why in the list, today or earlier');
    await shot(card, 'saywhy-light');
    await p.getByLabel(/Say why: XALATAN/).click(); await p.waitForTimeout(300);
    pass(!/Product 0/.test(await text(card)) && await p.getByTestId('count-again').count() === 0, 'an earlier product shows no place in the day');
    await p.getByTestId('why-loss').click(); await p.waitForTimeout(300);
    pass(/Type the loss of 2/.test(await text(card)), 'its steps come');
    await p.getByTestId('count-later').click(); await p.waitForTimeout(300);
    pass(await card.getAttribute('data-step') === 'list' && /XALATAN.*Type the loss of 2/.test((await text(box)).replace(/\s+/g, ' ')), 'back on the list, the step still waits');
    await p.getByLabel(/Say why: DULCOLAX/).click(); await p.getByTestId('why-sold').click(); await p.waitForTimeout(300); await p.getByTestId('count-fixed').click(); await p.waitForTimeout(300);
    pass(!/DULCOLAX/.test(await text(box)), 'today\'s one leaves once it is done'); await ctx.close(); }
  { const { p, ctx, card } = await open({ reasons: false });
    await p.getByTestId('count-start').click(); await count(p, 2); await count(p, 4);
    pass(await p.getByTestId('count-why').count() === 0 && /Type 2 in your software/.test(await text(card)), 'before migration 037 it does not ask why and still says what to do'); await ctx.close(); }
  { const { p, ctx, card } = await open({ plan: 'free' });
    await p.getByTestId('count-start').click(); await count(p, 2); await count(p, 4);
    pass(/Missing: 2\./.test(await text(card)) && !/15,772/.test(await text(card)), 'a plan without amounts sees no amount'); await ctx.close(); }

  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
