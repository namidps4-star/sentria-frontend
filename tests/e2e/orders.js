// The order check (F-ORDERCHECK): how many boxes to order and why, "I ordered it", and the pages behind one sidebar row.
const { chromium } = require('playwright');
const { LAUNCH, APP_URL } = require('./env');
const { openPage, tab } = require('./open-page');
const { signedIn } = require('./auth-mock');
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };
const day = (ago) => new Date(Date.now() - ago * 864e5).toISOString().slice(0, 10);

const line = (product, left, per_day, need) => ({ product, left, per_day, lasts_days: Math.round((left / per_day) * 10) / 10, need });
const BASE = { list_date: day(0), learned_days: 14, learn_days: 14, cover_days: 7, at_days: 3, can_mark: true };
const READY = {
  ...BASE, state: 'ready',
  order: [{ ...line('Amoxicillin 250 mg', 0, 2.2, 16), order: 16, why: { way: 'up', this_week: 15.4, last_week: 7, out_days: 1 } }, { ...line('Paracetamol 500 mg', 6, 3, 21), order: 15, why: { way: 'same', this_week: 21, last_week: 20, out_days: 0 } }, { ...line('Zinc 20 mg tablets for children, box of 100', 1, 5 / 7, 5), order: 4, why: { way: 'down', this_week: 5, last_week: 10, out_days: 0 } }],
  order_count: 3, on_way: [], enough: [line('Cough syrup 125 ml', 40, 0.143, 2), line('Eye drops 10 ml', 12, 0.02, 1)], enough_count: 25,
  fix: ['Vitamin C 1 g'], fix_count: 1, learning_count: 212, stopped: ['Sun cream SPF 50'], stopped_count: 1,
};

(async () => {
  const b = await chromium.launch(LAUNCH);
  const open = async ({ check = READY, status = 200, markStatus = 200, lang = 'en', vw = 1440, theme = 'light', ls = {}, page = true } = {}) => {
    const ctx = await b.newContext({ viewport: { width: vw, height: 900 }, locale: lang === 'fr' ? 'fr-FR' : 'en-US' });
    const p = await ctx.newPage(); p._errors = []; p._marks = []; p.on('pageerror', (e) => p._errors.push(e.message));
    const json = (r, body, code = 200) => r.fulfill({ status: code, contentType: 'application/json', body: JSON.stringify(body) });
    p._check = check; p._status = status;
    await p.route(/onrender\.com\//, (r) => {
      const url = new URL(r.request().url()).pathname;
      if (url === '/orders/check') return json(r, p._status === 200 ? p._check : { error_code: 'orders_unavailable' }, p._status);
      if (url === '/orders/marks') { const body = r.request().postDataJSON(); p._marks.push(body); return json(r, { items: body.items.map((i) => ({ product: i.product, ordered: i.qty, ordered_on: day(0) })) }, markStatus); }
      return json(r, url === '/alerts' ? [] : { recommendations: [], assignments: [], contractors: [] });
    });
    await p.addInitScript((v) => { if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.clear(); for (const [k, val] of Object.entries(v)) localStorage.setItem(k, val); } },
      { sentria_onboarded: 'true', sentria_company_name: 'Atlantis', sentria_sector: 'health', sentria_sectors: '["health"]', sentria_business_type: 'pharmacie', sentria_language: lang, sentria_theme: theme, sentria_guide_done: '1', ...ls });
    await signedIn(p, 'u-1', 'ama@pharma.test', { plan: 'pro' });
    await p.goto(APP_URL); await p.waitForTimeout(1500);
    if (page) {
      if (vw < 1024) { await p.getByRole('button', { name: /menu/i }).first().click(); await p.waitForTimeout(400); }
      await openPage(p, lang === 'fr' ? 'À commander' : 'What to order'); await p.waitForTimeout(700);
    }
    return { p, ctx };
  };
  const main = (p) => p.locator('main').innerText();
  const basket = (p) => p.getByTestId('order-basket');
  const qtys = (p) => p.getByTestId('order-qty').evaluateAll((e) => e.map((x) => x.value).join());

  console.log('== the sidebar is shorter, and nothing is lost');
  { const { p, ctx } = await open({ page: false });
    const rows = (await p.evaluate(() => [...document.querySelectorAll('aside nav [data-nav]')].map((x) => x.dataset.nav))).join(' ');
    pass(rows === 'dashboard tracking calendar sites contractors orders ask report settings', `nine rows for a pharmacy: ${rows}`);
    await p.locator('aside nav [data-nav=orders]').click(); await p.waitForTimeout(500);
    const tabs = () => p.getByTestId('view-tabs').getByRole('button').allInnerTexts();
    pass((await tabs()).join('|') === 'What to order|Receiving check|Stock count|Wholesalers', `Orders: ${(await tabs()).join(', ')}`);
    for (const [name, id] of [['Receiving check', 'receiving-empty'], ['Wholesalers', 'wholesalers-card'], ['What to order', 'orders']]) {
      await tab(p, name).click(); await p.waitForTimeout(500);
      pass(await p.getByTestId(id).isVisible() && await tab(p, name).getAttribute('aria-current') === 'page' && await p.locator('aside nav [data-nav=orders]').getAttribute('aria-current') === 'page', `${name} opens, and the Orders row stays lit`);
    }
    await p.locator('aside nav [data-nav=settings]').click(); await p.waitForTimeout(500);
    pass((await tabs()).join('|') === 'General|Profile|Subscription', `Settings: ${(await tabs()).join(', ')}`);
    await p.locator('aside nav [data-nav=dashboard]').click(); await p.waitForTimeout(500);
    pass(await p.getByTestId('view-tabs').count() === 0, 'a page on its own has no tabs');
    pass(p._errors.length === 0, 'no page errors ' + p._errors.join('|'));
    await ctx.close(); }
  { const { p, ctx } = await open({ page: false, ls: { sentria_departments: '{"health":["veterinaire"]}', sentria_business_type: 'veterinaire' } });
    await p.locator('aside nav [data-nav=orders]').click(); await p.waitForTimeout(500);
    pass(await tab(p, 'What to order').count() === 0 && await p.getByTestId('receiving-empty').isVisible(), 'a vet has no order check: the row opens the receiving check');
    await ctx.close(); }

  console.log("== the wholesaler's own site");
  { const { p, ctx } = await open();
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    await basket(p).getByRole('button', { name: "Add your wholesaler's website" }).click(); await p.waitForTimeout(400);
    const site = () => p.getByTestId('wholesaler-site').last();
    const add = async (name, link) => { await p.getByTestId('wholesaler-add').click(); await p.keyboard.type(name); await site().fill(link); await site().blur(); await p.waitForTimeout(150); };
    await add('Wholesaler A', 'http://ama:secret@www.wholesaler-a.test/shop?session=abc');
    pass(await p.getByTestId('wholesaler-open').getAttribute('href') === 'https://www.wholesaler-a.test/shop' && !/secret|session/.test(await p.evaluate(() => localStorage.sentria_wholesalers)), 'https only, and no login or session is kept');
    await add('Wholesaler B', 'javascript:alert(1)');
    pass(await p.getByTestId('wholesaler-open').count() === 1 && /does not work/.test(await main(p)), 'a wrong link is refused, and said');
    await site().fill('wholesaler-b.test'); await site().blur(); await p.waitForTimeout(150);
    await p.getByTestId('wholesaler-remove').first().click(); await p.getByTestId('wholesaler-undo').click(); await p.waitForTimeout(150);
    pass((await p.getByTestId('wholesaler-name').evaluateAll((e) => e.map((x) => x.value))).join() === 'Wholesaler A,Wholesaler B', 'removing one can be undone');
    await p.screenshot({ path: 'orders-wholesalers.png' });
    await tab(p, 'What to order').click(); await p.waitForTimeout(700);
    const links = basket(p).getByTestId('order-site');
    pass((await links.allInnerTexts()).join() === 'Wholesaler A,Wholesaler B', 'one button for each wholesaler, next to the order');
    await ctx.route(/wholesaler-a\.test/, (r) => r.fulfill({ status: 200, body: 'their site' }));
    const [theirs] = await Promise.all([ctx.waitForEvent('page'), links.first().click()]);
    await theirs.waitForLoadState(); await p.bringToFront(); await p.waitForTimeout(200);
    pass(theirs.url() === 'https://www.wholesaler-a.test/shop', 'it opens their site');
    await p.getByTestId('order-copy').click(); await p.waitForTimeout(200);
    pass(await p.evaluate(() => navigator.clipboard.readText()) === 'Amoxicillin 250 mg\t16\nParacetamol 500 mg\t15\nZinc 20 mg tablets for children, box of 100\t4' && /List copied/.test(await basket(p).innerText()), 'Copy takes the whole list, with the boxes');
    const [file] = await Promise.all([p.waitForEvent('download'), p.getByTestId('order-download').click()]);
    const csv = require('fs').readFileSync(await file.path(), 'utf8');
    pass(/^order-\d{4}-\d\d-\d\d\.csv$/.test(file.suggestedFilename()) && /"Paracetamol 500 mg",15/.test(csv) && csv.trim().split('\n').length === 4, 'Download gives the same list as a file');
    await p.screenshot({ path: 'orders-sites.png' });
    pass(p._errors.length === 0, 'no page errors ' + p._errors.join('|'));
    await ctx.close(); }

  console.log('== how many, and why');
  { const { p, ctx } = await open();
    const rows = p.getByTestId('order-line');
    pass(await rows.count() === 3 && await qtys(p) === '16,15,4' && /Sold out/.test(await rows.nth(0).innerText()), 'the exact number of boxes, what is sold out first');
    pass(/35 boxes/.test(await basket(p).innerText()) && /3 medicines/.test(await basket(p).innerText()), 'one order for all of it: 35 boxes, 3 medicines');
    await rows.nth(1).getByTestId('order-why-open').click(); await p.waitForTimeout(200);
    pass(/Sells 3 a day\. For 7 days you need 21\. You have 6\. 21 minus 6 = 15 boxes\./.test(await p.getByTestId('order-why').innerText()), 'a tap on the name shows the sum: 21 minus 6 is 15');
    await rows.nth(2).getByTestId('order-why-open').click(); await rows.nth(0).getByTestId('order-why-open').click(); await p.waitForTimeout(200);
    pass(/Sells slower: about 5 this week, 10 the week before/.test(await rows.nth(2).innerText()) && /You need less than the week before: 5, not 10\./.test(await rows.nth(2).innerText()), 'ten last week, five this week: it says why the number went down');
    pass(/Sells faster: about 15 this week, 7 the week before/.test(await rows.nth(0).innerText()) && /You need more than the week before: 16, not 7\. Sold out 1 day this week/.test(await rows.nth(0).innerText()), 'and why one went up, with the day it was sold out');
    pass(await rows.nth(1).getByTestId('order-change').count() === 0 && /close to the week before/.test(await rows.nth(1).innerText()), 'nothing moved: no arrow');
    pass(/Not sold this week/.test(await p.getByTestId('order-stopped').innerText()) && /Sun cream/.test(await p.getByTestId('order-stopped').innerText()), 'what stopped selling is not ordered, and said');
    await p.screenshot({ path: 'orders-reasons.png' });
    const all = await main(p);
    pass(/about 2 a day/.test(all) && /5 a week/.test(all) && /about 1 a month/.test(all) && /9 months/.test(all), 'a speed is said per day, week or month');
    pass(/SentrIA does not send orders/.test(all) && /And 23 more/.test(all) && /less than zero.*Vitamin C 1 g/s.test(all) && /212 products/.test(all), 'what it does not do, and what it cannot say');
    await p.screenshot({ path: 'orders-ready.png' });

    await p.getByTestId('order-qty').nth(1).fill('10'); await p.getByRole('checkbox', { name: 'Order Amoxicillin 250 mg' }).uncheck(); await p.waitForTimeout(150);
    pass(/14 boxes/.test(await basket(p).innerText()) && /2 medicines/.test(await basket(p).innerText()), 'change a number, leave one out: the order follows');
    await p.getByTestId('order-done').click(); await p.waitForTimeout(500);
    pass(p._marks.length === 1 && p._marks[0].items.map((i) => `${i.product.slice(0, 4)} ${i.qty}`).join() === 'Para 10,Zinc 4', 'one click says all of it is ordered, once');
    const way = await p.getByTestId('order-onway').innerText();
    pass(await rows.count() === 1 && /Amoxicillin/.test(await rows.first().innerText()) && /Paracetamol 500 mg/.test(way) && /10 boxes/.test(way) && /4 boxes/.test(way), 'they wait under Already ordered, and the one left out stays');
    await p.getByRole('button', { name: 'Undo Paracetamol 500 mg' }).click(); await p.waitForTimeout(500);
    pass(p._marks[1].items[0].qty === 0 && await rows.count() === 2 && /Paracetamol/.test(await rows.nth(1).innerText()), 'Undo puts it back at its place');
    await p.getByRole('checkbox', { name: 'Order Paracetamol 500 mg' }).uncheck(); await p.waitForTimeout(150);
    pass(await p.getByTestId('order-done').isDisabled() && await p.getByTestId('order-copy').isDisabled(), 'an empty order cannot be copied or sent');
    pass(p._errors.length === 0, 'no page errors ' + p._errors.join('|'));
    await ctx.close(); }
  { const { p, ctx } = await open({ markStatus: 503 });
    await p.getByTestId('order-done').click(); await p.waitForTimeout(400);
    pass(/not saved/.test(await p.getByRole('alert').first().innerText()) && await p.getByTestId('order-line').count() === 3, 'a refused save says so and moves nothing');
    await ctx.close(); }
  { const { p, ctx } = await open({ check: { ...READY, can_mark: false } });
    pass(await p.getByTestId('order-done').count() === 0 && await p.getByTestId('order-copy').isEnabled() && await p.getByTestId('order-line').count() === 3, 'without the table there is no such button, and the list stays');
    await ctx.close(); }

  console.log('== no number when there is none to give');
  for (const [check, id, re] of [
    [{ ...BASE, state: 'learning', learned_days: 1 }, 'order-learning', /1\s+of 14 days/],
    [{ ...BASE, state: 'stale', list_date: day(4) }, 'order-stale', /would be wrong/],
    [{ ...BASE, state: 'no_list', list_date: null, learned_days: 0 }, 'order-nolist', /Connect my software/],
    [{ ...READY, order: [], order_count: 0 }, 'order-none', /Nothing to order today/],
  ]) {
    const { p, ctx } = await open({ check });
    const t = await p.getByTestId(id).innerText();
    pass(re.test(t) && await p.getByTestId('order-line').count() === 0, `${id}: ${t.split('\n')[0]}`);
    if (id === 'order-learning') {
      const bar = p.getByRole('progressbar', { name: 'Days of lists' });
      pass(await bar.getAttribute('aria-valuenow') === '1' && await bar.getAttribute('aria-valuemax') === '14', 'the dial says 1 of 14 to a screen reader too');
      await p.waitForTimeout(1600); await p.screenshot({ path: 'orders-learning.png' });
    }
    await ctx.close();
  }
  { const { p, ctx } = await open({ status: 503 });
    pass(await p.getByTestId('order-failed').isVisible(), 'the API is down: it says the list could not be loaded');
    p._status = 200; await p.getByRole('button', { name: 'Try again' }).click(); await p.waitForTimeout(500);
    pass(await p.getByTestId('order-line').count() === 3, 'Try again loads it');
    await ctx.close(); }

  console.log('== the example, on a test link');
  { const { p, ctx } = await open({ status: 404 });
    const asked = []; p.on('request', (r) => { if (/\/orders\//.test(r.url())) asked.push(r.url()); });
    pass(await p.getByTestId('order-failed').isVisible(), 'the API does not have the order check: my pharmacy cannot load');
    await p.getByRole('button', { name: 'Example: day 1' }).click(); await p.waitForTimeout(1700);
    pass(/1\s+of 14 days/.test(await p.getByTestId('order-learning').innerText()) && /Made-up medicines/.test(await main(p)), 'the dial at day 1, named as an example');
    await p.screenshot({ path: 'orders-example-dial.png' });
    await p.getByRole('button', { name: 'Example: order list' }).click(); await p.waitForTimeout(400);
    const n = await p.getByTestId('order-line').count();
    pass(n === 3 && /Your whole order/.test(await basket(p).innerText()) && /52 boxes/.test(await basket(p).innerText()), 'the order list, for the first wholesaler');
    await p.screenshot({ path: 'orders-example-list.png' });
    await p.getByTestId('order-place').nth(1).click(); await p.waitForTimeout(200);
    pass(/Get it from Wholesaler B/.test(await p.getByTestId('order-line').first().innerText()) && /Sells slower: about 5 this week, 10 the week before/.test(await main(p)), 'the second one: what it had before wears a tag');
    await p.screenshot({ path: 'orders-example-second.png' });
    await p.getByTestId('order-split').click(); await p.waitForTimeout(300); await p.screenshot({ path: 'orders-example-carts.png' });
    for (let i = 0; i < 2; i++) { await p.getByTestId('cart-order').first().click(); await p.waitForTimeout(200); await p.getByTestId('cart-done').click(); await p.waitForTimeout(400); }
    await p.getByTestId('carts-back').click(); await p.waitForTimeout(300);
    pass(/Nothing to order/.test(await main(p)) && /15 boxes/.test(await p.getByTestId('order-onway').innerText()) && !asked.length && !p._marks.length, 'I ordered it works, and nothing is sent');
    await p.getByRole('button', { name: 'My pharmacy' }).click(); await p.waitForTimeout(600);
    pass(await p.getByTestId('order-failed').isVisible() && !/Made-up/.test(await main(p)), 'back to my pharmacy: no example left');
    pass(p._errors.length === 0, 'no page errors ' + p._errors.join('|'));
    await ctx.close(); }

  console.log('== French, dark, and a phone');
  { const { p, ctx } = await open({ lang: 'fr', theme: 'dark' });
    await p.getByTestId('order-why-open').nth(1).click(); await p.waitForTimeout(250);
    const t = await main(p);
    pass(/35 boîtes/.test(t) && /21 moins 6/.test(t) && /SentrIA n'envoie pas de commande/.test(t) && /C'est commandé/.test(t) && !/\b(Order|boxes|week|Sells)\b/.test(t), 'all of it in French');
    await p.screenshot({ path: 'orders-fr-dark.png' });
    await ctx.close(); }
  { const { p, ctx } = await open({ vw: 390, lang: 'fr', check: { ...BASE, state: 'learning', learned_days: 9 } });
    const wide = await p.evaluate(() => { const m = document.querySelector('main'); return m.scrollWidth - m.clientWidth; });
    pass(wide <= 0 && /9\s+sur 14 jours/.test(await p.getByTestId('order-learning').innerText()), 'the dial fits a phone, in French');
    await p.waitForTimeout(1600); await p.screenshot({ path: 'orders-learning-phone.png' });
    await ctx.close(); }
  for (const lang of ['en', 'fr']) {
    const { p, ctx } = await open({ vw: 390, lang });
    await p.getByTestId('order-why-open').nth(1).click(); await p.waitForTimeout(300);
    const wide = await p.evaluate(() => { const m = document.querySelector('main'); return m.scrollWidth - m.clientWidth; });
    pass(await p.getByTestId('order-why').count() === 1 && wide <= 0, `${lang} phone: the sum opens under the row, nothing is wider than the screen (${wide})`);
    pass(/^(My pharmacy|Ma pharmacie)/.test(await p.getByTestId('example-bar').innerText()), `${lang} phone: the test bar starts on the real pharmacy`);
    await p.screenshot({ path: `orders-phone-${lang}.png` });
    await basket(p).scrollIntoViewIfNeeded(); await p.waitForTimeout(200); await p.screenshot({ path: `orders-phone-basket-${lang}.png` });
    await ctx.close();
  }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nAll good');
  process.exit(fails ? 1 : 0);
})();
