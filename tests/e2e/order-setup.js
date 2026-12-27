// The order page with made-up lists: shared by ordersources.js (the list) and ordercarts.js (the carts).
const { APP_URL } = require('./env');
const { openPage } = require('./open-page');
const { signedIn } = require('./auth-mock');
const TODAY = new Date().toISOString().slice(0, 10);
const line = (product, left, need, sources = []) => ({ product, left, per_day: 2, lasts_days: left / 2, need, order: need - left, sources });
const src = (wholesaler, has) => ({ wholesaler, has, on: '2026-12-01' });
const LIST = () => [line('Amoxicillin 250 mg', 0, 14), line('Paracetamol 500 mg', 2, 14), line('Zinc 20 mg', 1, 14, [src('ubipharm', false), src('gapob', true)])];
const W = (names) => JSON.stringify({ pharmacie: names.map((name, i) => ({ id: `w-${i}`, name, site: name === 'PromoPharma' ? null : `https://www.${name.toLowerCase()}.test/order` })) });

/** `b` is the browser. The page keeps what the app sent: `_facts`, `_marks`; `_status` and `_markStatus` make a save fail. */
const opener = (b) => {
  const open = async ({ names = ['UbiPharm', 'GAPOB', 'PromoPharma'], order = LIST(), can_source = true, on_way = [], sites = W(names), lang = 'en', vw = 1440, theme = 'light', url = APP_URL } = {}) => {
    const ctx = await b.newContext({ acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'], viewport: { width: vw, height: 900 }, locale: lang === 'fr' ? 'fr-FR' : 'en-US' });
    const p = await ctx.newPage(); p._errors = []; p._facts = []; p._marks = []; p._status = 200; p._markStatus = 200; p.on('pageerror', (e) => p._errors.push(e.message));
    const json = (r, body, code = 200) => r.fulfill({ status: code, contentType: 'application/json', body: JSON.stringify(body) });
    const check = { list_date: TODAY, learned_days: 14, learn_days: 14, cover_days: 7, at_days: 3, can_mark: true, can_source, state: 'ready', order, order_count: order.length, on_way, enough: [], enough_count: 0, fix: [], fix_count: 0, learning_count: 0 };
    await p.route(/onrender\.com\//, (r) => {
      const url = new URL(r.request().url()).pathname;
      if (url === '/orders/check') return json(r, check);
      if (url === '/orders/sources' && r.request().method() === 'GET') return json(r, { persisted: true, wholesalers: {} });
      if (url === '/orders/sources') { p._facts.push(r.request().postDataJSON().items); return json(r, { saved: 1 }, p._status); }
      if (url === '/orders/marks') { const body = r.request().postDataJSON(); p._marks.push(body); return json(r, { items: body.items.map((i) => ({ product: i.product, ordered: i.qty, ordered_on: TODAY })) }, p._markStatus); }
      return json(r, url === '/alerts' ? [] : { recommendations: [], assignments: [], contractors: [] });
    });
    await p.addInitScript((v) => { if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.clear(); for (const [k, val] of Object.entries(v)) localStorage.setItem(k, val); } },
      { sentria_onboarded: 'true', sentria_company_name: 'Atlantis', sentria_sector: 'health', sentria_sectors: '["health"]', sentria_business_type: 'pharmacie', sentria_language: lang, sentria_theme: theme, sentria_guide_done: '1', sentria_wholesalers: sites });
    await signedIn(p, 'u-1', 'ama@pharma.test', { plan: 'pro' });
    await p.goto(url); await p.waitForTimeout(1300);
    if (vw < 1024) { await p.getByRole('button', { name: /menu/i }).first().click(); await p.waitForTimeout(400); }
    await openPage(p, lang === 'fr' ? 'À commander' : 'What to order'); await p.waitForTimeout(600);
    return { p, ctx };
  };
  return open;
};
module.exports = { line, src, opener, TODAY };
