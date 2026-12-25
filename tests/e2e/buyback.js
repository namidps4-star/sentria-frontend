// "Buy back and resell" (F-BUYBACK), a made-up example on a test link, in the wholesaler department only: the wholesaler asks, two pharmacies answer.
const { chromium } = require('playwright');
const { LAUNCH, APP_URL } = require('./env');
const { openPage } = require('./open-page');
const { signedIn } = require('./auth-mock');
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };

(async () => {
  const b = await chromium.launch(LAUNCH);
  const open = async ({ lang = 'en', vw = 1440, theme = 'light', departments = ['grossiste-pharma'] } = {}) => {
    const ctx = await b.newContext({ viewport: { width: vw, height: 900 }, locale: lang === 'fr' ? 'fr-FR' : 'en-US' });
    const p = await ctx.newPage(); p._errors = []; p._sent = []; p.on('pageerror', (e) => p._errors.push(e.message));
    await p.route(/onrender\.com\//, (r) => { if (r.request().method() !== 'GET') p._sent.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'application/json', body: /\/alerts/.test(r.request().url()) ? '[]' : '{"recommendations":[],"assignments":[],"contractors":[]}' }); });
    await p.addInitScript((v) => { if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.clear(); for (const [k, val] of Object.entries(v)) localStorage.setItem(k, val); } },
      { sentria_onboarded: 'true', sentria_company_name: 'Atlantis', sentria_sector: 'health', sentria_sectors: '["health"]', sentria_business_type: departments[0], sentria_departments: JSON.stringify({ health: departments }), sentria_language: lang, sentria_theme: theme, sentria_guide_done: '1' });
    await signedIn(p, 'u-1', 'ama@pharma.test', { plan: 'pro' });
    await p.goto(APP_URL); await p.waitForTimeout(1300);
    if (vw < 1024) { await p.getByRole('button', { name: /menu/i }).first().click(); await p.waitForTimeout(400); }
    await openPage(p, lang === 'fr' ? 'Grossistes' : 'Wholesalers'); await p.waitForTimeout(600);
    return { p, ctx, id: (x) => p.getByTestId(x), bar: (n) => p.getByTestId('example-bar').getByRole('button').nth(n).click() };
  };
  const wide = (p) => p.evaluate(() => { const m = document.querySelector('main'); return m.scrollWidth - m.clientWidth; });

  console.log('== who sees it');
  { const { p, ctx, id } = await open({ departments: ['pharmacie'] });
    pass(await id('wholesalers-card').isVisible() && await id('example-bar').count() === 0 && await id('buyback-title').count() === 0, 'a pharmacy sees its wholesalers and no example');
    await ctx.close(); }
  { const { p, ctx, id, bar } = await open({ departments: ['pharmacie', 'grossiste-pharma'] });
    const tab = (n) => id('wholesaler-department').nth(n).click();
    pass(await id('example-bar').count() === 0, 'both departments: nothing on the pharmacy tab');
    await tab(1); await bar(1);
    pass(await id('buyback-title').isVisible() && !(await id('wholesalers-card').isVisible()), 'the wholesaler tab offers it');
    await bar(0);
    pass(await id('example-bar').isVisible() && await id('wholesaler-department').nth(1).getAttribute('aria-pressed') === 'true', 'back to the list: still the wholesaler department');
    await tab(0);
    await id('example-bar').waitFor({ state: 'detached', timeout: 3000 }).catch(() => {}); // it leaves a frame or two after the tap
    pass(await id('example-bar').count() === 0, 'the pharmacy tab again: gone');
    pass(p._errors.length === 0, 'no page errors ' + p._errors.join('|'));
    await ctx.close(); }

  console.log('== asked, two yeses, delivered');
  { const { p, ctx, id, bar } = await open();
    pass(await id('wholesalers-card').isVisible() && !(await id('buyback-title').isVisible()), 'the tab opens on the real wholesalers');
    await bar(2);
    pass(await id('buyback-none').isVisible(), 'nothing asked: the pharmacy has no question');
    await id('buyback-back').click();
    pass(/Made-up pharmacies, nothing is sent\. Not live yet\./.test(await id('example-bar').innerText()), 'it says it is an example, and not live');
    const deal = id('buyback-deal');
    pass(await id('buyback-row').count() === 4 && /12 boxes will not sell/.test(await deal.innerText()) && /10,800\sF/.test(await deal.innerText()) && /8,400\sF/.test(await deal.innerText()) && /2,400\sF/.test(await id('buyback-earns').innerText()), '12 boxes: 10,800 in, 8,400 out, 2,400 earned');
    await p.screenshot({ path: 'buyback-wholesaler.png' });
    await id('buyback-ask').click(); await id('buyback-see').click();
    const q = id('buyback-question');
    pass(/Pharmacy A/.test(await id('buyback-who').innerText()) && /buy back 12 boxes/.test(await q.innerText()) && /8,400\sF/.test(await q.innerText()), 'Pharmacy A is asked first, with what it gets');
    pass(await id('buyback-yes').isDisabled(), 'no yes before the boxes were looked at');
    for (const box of await q.getByRole('checkbox').all()) await box.check();
    await p.screenshot({ path: 'buyback-pharmacy.png' });
    await id('buyback-yes').click();
    pass(/Pharmacy B/.test(await id('buyback-who').innerText()) && /10,800\sF/.test(await q.innerText()) && /1,200\sF/.test(await q.innerText()), 'then Pharmacy B: it pays 10,800 and saves 1,200');
    await p.screenshot({ path: 'buyback-second.png' });
    await id('buyback-yes').click(); await id('buyback-back').click();
    pass(/Two yeses/.test(await id('buyback-row').nth(1).innerText()), 'two yeses: the boxes can be picked up');
    await id('buyback-delivered').click();
    pass(/12 boxes saved, 2,400\sF earned/.test(await id('buyback-sum').innerText()), 'delivered: what was saved and earned');
    await id('buyback-row').nth(0).click(); await id('buyback-ask').click(); await id('buyback-see').click(); await id('buyback-no').click(); await id('buyback-back').click();
    pass(/Refused/.test(await id('buyback-row').nth(0).innerText()) && await id('buyback-ask').count() === 0, 'one no: nothing moves');
    await bar(0); await bar(1);
    pass(/Refused/.test(await id('buyback-row').nth(0).innerText()), 'a look at the real page does not lose the example');
    await id('buyback-reset').click();
    pass(await id('buyback-step').count() === 0, 'it can start again');
    pass(p._sent.filter((u) => /buyback|orders/.test(u)).length === 0 && p._errors.length === 0, 'nothing was sent, no page errors ' + p._errors.join('|'));
    await ctx.close(); }

  console.log('== French, dark, phone');
  for (const [lang, theme, vw] of [['fr', 'dark', 1440], ['fr', 'light', 390], ['en', 'dark', 390]]) {
    const { p, ctx, id, bar } = await open({ lang, theme, vw });
    await bar(1);
    const text = await p.locator('main').innerText();
    pass(lang === 'en' || (/Racheter et revendre/.test(text) && /Pas encore disponible/.test(text) && !/Pharmacy|boxes/.test(text)), `${lang} ${vw}: every word in its language`);
    pass(await wide(p) <= 0, `${lang} ${vw}: the wholesaler's screen fits`);
    await p.screenshot({ path: `buyback-${lang}-${theme}-${vw}.png` });
    await id('buyback-deal').scrollIntoViewIfNeeded(); await id('buyback-ask').click(); await id('buyback-see').click();
    pass(await wide(p) <= 0, `${lang} ${vw}: the pharmacy's screen fits`);
    await id('buyback-question').scrollIntoViewIfNeeded(); await p.screenshot({ path: `buyback-q-${lang}-${theme}-${vw}.png` });
    pass(p._errors.length === 0, 'no page errors ' + p._errors.join('|'));
    await ctx.close();
  }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nAll good');
  process.exit(fails ? 1 : 0);
})();
