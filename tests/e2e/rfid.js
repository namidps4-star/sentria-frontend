// PH-RFID: a stock count with a radio reader. The reader is played by the keyboard, because that is how a real one talks to
// the page: it types the number of each label, then Enter. Labels put on boxes, a count over two shelves with a dead
// network and a refresh in the middle, the wrong lines, the figures typed by hand, the file, the refusals, French, dark, 390 px.
//   E2E_API=http://localhost:8123 sends the calls to a running backend instead of the stand-in below.
const fs = require('fs');
const { LAUNCH, APP_URL } = require('./env');
const { openPage } = require('./open-page');
const { chromium } = require('playwright');
const { signedIn } = require('./auth-mock');
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const real = process.env.E2E_API;
const run = Date.now().toString(16).toUpperCase().padStart(12, '0');
const tag = (n) => `E280${run}${n.toString(16).toUpperCase().padStart(8, '0')}`;
const many = (from, n) => Array.from({ length: n }, (_, i) => tag(from + i));
const AMOX = 'Amoxicilline 250 mg', D1000 = 'Doliprane 1000 mg', D500 = 'Doliprane 500 mg', VIT = 'Vitamine C 1 g', SIROP = 'Sirop toux 125 ml';

/** The API, small: one pharmacy, the same rules as pipeline/rfid_*.py. */
function standIn() {
  const s = { stock: { [AMOX]: 6, [D1000]: 3, [D500]: 40, [VIT]: 2, [SIROP]: 4, 'Crème ouverte': 2.5 }, piles: [], tags: {}, counts: [], plan: true, persisted: true, off: false, listDate: day(0), calls: [] };
  const box = (t) => { const x = s.piles.find((y) => y.id === s.tags[t]); return x ? { product: x.product, batch: x.batch, expiry: x.expiry } : null; };
  const boxes = (tags) => Object.fromEntries(tags.map((t) => [t, box(t)]));
  const line = { line_key: 'line-0001', code: '3400936000001', product: AMOX, batch: 'L042B', expiry: day(40), quantity: 6 };
  const labelled = () => s.piles.filter((x) => x.line_key).reduce((n, x) => n + x.boxes, 0);
  const shown = (c) => ({ id: c.id, status: c.closed ? 'closed' : 'open', list_date: c.list_date, created_at: c.at, closed_at: c.closed ?? null, summary: c.summary ?? null, read: Object.keys(c.reads).length });
  const result = (c) => {
    const found = {}, shelves = {}, dates = {}; let unknown = 0;
    for (const [t, shelf] of Object.entries(c.reads)) {
      const b = box(t); if (!b) { unknown++; continue; }
      found[b.product] = (found[b.product] ?? 0) + 1; (shelves[b.product] ??= new Set()).add(shelf);
      if (b.expiry && b.expiry <= day(90)) { const d = dates[b.product + b.expiry] ??= { ...b, expired: b.expiry < day(0), boxes: 0, shelves: [shelf] }; d.boxes++; }
    }
    const lines = [], none = { products: 0, boxes: 0 }; let good = 0;
    for (const [product, listed] of Object.entries(s.stock)) {
      const seen = found[product] ?? 0, hand = c.hand[product] ?? null, have = hand ?? seen, lab = s.piles.filter((x) => x.product === product).reduce((n, x) => n + x.boxes, 0);
      if (!seen && hand === null && !lab) { none.products++; none.boxes += listed; continue; }
      if (have === listed) { good++; if (hand === null) continue; }
      const state = have === listed ? 'good' : hand === null && lab < listed ? 'by_hand' : have > listed ? 'more' : have ? 'less' : 'unseen';
      lines.push({ product, listed, found: seen, hand, gap: have - listed, state, on_list: true, labelled: lab, shelves: [...(shelves[product] ?? [])] });
    }
    const order = ['less', 'more', 'by_hand', 'unseen', 'good']; lines.sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
    const list = Object.values(dates).sort((a, b) => a.expiry.localeCompare(b.expiry));
    return { boxes: Object.keys(c.reads).length - unknown, unknown, good, states: {}, lines, lines_count: lines.length, dates: list, dates_count: list.length, no_label: none };
  };
  s.answer = (method, path, q, body) => {
    const open = s.counts.find((c) => !c.closed);
    if (!s.plan) return [403, { error_code: 'plan_required' }];
    if (path === '/scans') return [200, { persisted: true, scans: [{ id: 'scan-1', status: 'closed', created_at: new Date().toISOString(), lines: 1, boxes: 6 }] }];
    if (path === '/tags/scan/scan-1') return [200, { id: 'scan-1', lines: [{ ...line, labelled: labelled() }] }];
    if (path === '/tags/products') return [200, { products: Object.keys(s.stock).filter((n) => n.toLowerCase().includes(q.get('q').toLowerCase())) }];
    if (path === '/tags/look') return [200, { tags: boxes(body.tags) }];
    if (path === '/tag-piles' && method === 'GET') return [200, { persisted: s.persisted, piles: [...s.piles].reverse() }];
    if (path === '/tag-piles') {
      const taken = body.tags.filter((t) => s.tags[t]); if (taken.length) return [409, { error_code: 'tags_taken', tags: boxes(taken) }];
      if (body.tags.length !== body.boxes) return [409, { error_code: 'boxes_differ' }];
      const from = body.scan_id ? line : body, pile = { id: body.pile_id, product: from.product, batch: from.batch, expiry: from.expiry, boxes: body.boxes, scan_id: body.scan_id ?? null, line_key: body.line_key ?? null, created_at: new Date().toISOString() };
      s.piles.push(pile); body.tags.forEach((t) => { s.tags[t] = pile.id; }); return [200, pile];
    }
    if (path.startsWith('/tag-piles/')) { const id = path.split('/')[2]; s.piles = s.piles.filter((x) => x.id !== id); for (const t of Object.keys(s.tags)) if (s.tags[t] === id) delete s.tags[t]; return [200, { undone: true }]; }
    if (path === '/tag-counts' && method === 'GET') return [200, { persisted: s.persisted, list_date: s.listDate, list_products: Object.keys(s.stock).length, open: open ? shown(open) : null, closed: s.counts.filter((c) => c.closed).map(shown) }];
    if (path === '/tag-counts') { if (open) return [200, shown(open)]; const c = { id: `count-${s.counts.length + 1}`, at: new Date().toISOString(), list_date: s.listDate, reads: {}, hand: {} }; s.counts.unshift(c); return [200, shown(c)]; }
    const [, , id, what] = path.split('/'), c = s.counts.find((x) => x.id === id);
    if (!c) return [404, { error_code: 'count_unknown' }];
    if (method === 'DELETE') { s.counts = s.counts.filter((x) => x !== c); return [200, { dropped: true }]; }
    if (c.closed && what !== 'close' && method !== 'GET') return [410, { error_code: 'count_closed' }];
    if (what === 'reads') { body.tags.forEach((t) => { c.reads[t] ??= body.shelf; }); return [200, { read: Object.keys(c.reads).length, tags: boxes(body.tags) }]; }
    if (what === 'hand') { if (body.quantity === null) delete c.hand[body.product]; else c.hand[body.product] = body.quantity; return [200, body]; }
    if (what === 'close') { c.result = result(c); c.closed = new Date().toISOString(); c.summary = { boxes: c.result.boxes, good: c.result.good, to_see: c.result.lines.filter((l) => l.state !== 'good').length }; }
    return [200, { ...shown(c), result: c.result ?? result(c) }];
  };
  return s;
}

(async () => {
  const b = await chromium.launch(LAUNCH);
  const open = async ({ api = standIn(), lang = 'en', vw = 1440, theme = 'light', department = 'pharmacie', live = false, state } = {}) => {
    const ctx = await b.newContext({ viewport: { width: vw, height: 900 }, locale: lang === 'fr' ? 'fr-FR' : 'en-US', acceptDownloads: true, deviceScaleFactor: process.env.E2E_SCALE ? Number(process.env.E2E_SCALE) : 1, storageState: state });
    const p = await ctx.newPage(); p._errors = []; p.on('pageerror', (e) => p._errors.push(e.message));
    await p.route(/onrender\.com\//, async (r) => {
      const req = r.request(), u = new URL(req.url()), path = u.pathname, cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (req.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { ...cors, 'access-control-allow-headers': 'authorization, content-type' } });
      const send = (status, body) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
      if (/^\/(tag-|tags\/|scans)/.test(path)) {
        if (api.off) return r.abort('internetdisconnected');
        const body = req.postData() ? JSON.parse(req.postData()) : undefined;
        api.calls.push({ method: req.method(), path, body });
        if (!real || !live) return send(...api.answer(req.method(), path, u.searchParams, body));
        u.searchParams.delete('site_id'); if (body) delete body.site_id;
        const a = await fetch(`${real}${path}${u.search}`, { method: req.method(), headers: { authorization: 'Bearer tok-boss', 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
        return send(a.status, await a.json());
      }
      if (path === '/sites') return send(200, { sites: [{ id: 's1', name: 'Cotonou', location: 'Cotonou, Bénin' }], persisted: true, max_sites: 50 });
      return send(200, path === '/alerts' ? [] : { recommendations: [], assignments: [], contractors: [] });
    });
    await p.addInitScript((v) => { if (!sessionStorage.x) { sessionStorage.x = 1; for (const [k, val] of Object.entries(v)) localStorage.setItem(k, val); } },
      { sentria_onboarded: 'true', sentria_company_name: 'Atlantis', sentria_sector: 'health', sentria_sectors: '["health"]', sentria_business_type: department, sentria_language: lang, sentria_theme: theme, sentria_guide_done: '1' });
    await signedIn(p, 'u-1', 'ama@pharma.test', { plan: 'pro' });
    await enter(p, lang, vw);
    return p;
  };
  const enter = async (p, lang = 'en', vw = 1440, page = lang === 'fr' ? 'Inventaire' : 'Stock count') => {
    await p.goto(APP_URL); await p.waitForTimeout(1300);
    if (vw < 1024) { await p.getByRole('button', { name: /menu/i }).first().click(); await p.waitForTimeout(400); }
    await openPage(p, page); await p.waitForTimeout(600);
  };
  const id = (p, name) => p.getByTestId(name);
  const text = (p, name) => id(p, name).innerText();
  /** The reader: types each number, then Enter. */
  const gun = async (p, tags) => { for (const t of tags) await p.keyboard.type(`${t}\n`); };
  /** The same on a computer whose keyboard is French: the reader's keys write other letters. */
  const FR = { 0: 'à', 1: '&', 2: 'é', 3: '"', 4: "'", 5: '(', 6: '-', 7: 'è', 8: '_', 9: 'ç', A: 'Q' };
  const frenchGun = (p, tags) => p.evaluate(([list, fr]) => {
    const key = (k, code) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: k, code, bubbles: true, cancelable: true }));
    for (const t of list) { for (const c of t) key(fr[c] ?? c, /\d/.test(c) ? `Digit${c}` : `Key${c}`); key('Enter', 'Enter'); }
  }, [tags, FR]);
  const says = async (p, name, words, ms = 6000) => { const end = Date.now() + ms; while (Date.now() < end) { if (words.test(await id(p, name).innerText({ timeout: 300 }).catch(() => ''))) return true; await p.waitForTimeout(80); } console.log('     saw: ' + (await id(p, name).innerText({ timeout: 300 }).catch(() => 'nothing'))); return false; };
  const typed = async (p, product, boxes, tags, { lot, month } = {}) => {
    await id(p, 'product-search').fill(product.slice(0, 12)); await p.getByTestId('product-pick').filter({ hasText: product }).click();
    await id(p, 'pile-boxes').fill(String(boxes)); if (lot) await id(p, 'pile-lot').fill(lot); if (month) await id(p, 'pile-expiry').pressSequentially(month);
    await id(p, 'pile-go').click(); await gun(p, tags);
    await says(p, 'pile-say', /The count is right/); await id(p, 'pile-save').click(); await id(p, 'pile-kept').waitFor();
  };
  const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);

  const api = standIn();
  const amox = many(1, 6), d1000 = many(100, 3), d500 = many(200, 2), vit = many(300, 2), stranger = tag(999);
  let p = await open({ api, live: true });

  console.log('== the page');
  pass(await id(p, 'inventory-home').isVisible() && /products\./.test(await text(p, 'list-day')), 'a pharmacy finds the count next to its orders: ' + await text(p, 'list-day'));
  await p.screenshot({ path: 'rfid-home.png', fullPage: true });

  console.log('== labels on a delivery scanned with a phone');
  await id(p, 'go-link').click(); await id(p, 'scan-open').first().click();
  pass(/L042B/.test(await text(p, 'scan-line')) && /0 of 6 labelled/.test(await text(p, 'scan-line')), 'its lines are there, with the lot and date filled in');
  await p.screenshot({ path: 'rfid-link.png', fullPage: true });
  await id(p, 'scan-line-go').click(); await id(p, 'pile-read').waitFor();
  pass(/waiting/.test(await text(p, 'reader-state')) && await id(p, 'pile-save').isDisabled(), 'it waits for the reader, and nothing can be saved yet');
  await gun(p, amox.slice(0, 5));
  pass(await says(p, 'pile-say', /1 missing/) && await text(p, 'pile-count') === '5' && await id(p, 'pile-save').isDisabled(), 'five labels for six boxes: one missing, and it cannot be saved');
  await p.screenshot({ path: 'rfid-pile-short.png', fullPage: true });
  await gun(p, [...amox, ...amox]);
  pass(await says(p, 'pile-say', /The count is right/) && await text(p, 'pile-count') === '6', 'labels read again count once');
  await gun(p, [stranger]);
  pass(await says(p, 'pile-say', /1 too many/) && await id(p, 'pile-save').isDisabled(), 'a label from the roll nearby is one too many, and it cannot be saved');
  await id(p, 'pile-again').click(); await gun(p, amox);
  pass(await says(p, 'pile-say', /The count is right/), 'read again without the roll');
  await p.screenshot({ path: 'rfid-pile-right.png', fullPage: true });
  await id(p, 'pile-save').click(); await id(p, 'pile-kept').waitFor();
  pass(/6 boxes of Amoxicilline/.test(await text(p, 'pile-kept')) && /Lot L042B/.test(await text(p, 'pile')), 'the pile is kept, with its lot');
  await id(p, 'scan-open').first().click();
  pass(/6 of 6 labelled/.test(await text(p, 'scan-line')) && await id(p, 'scan-line-go').count() === 0, 'the line is done');

  console.log('== labels on boxes already on the shelf');
  await id(p, 'product-search').fill('zzz'); await id(p, 'product-none').waitFor();
  await id(p, 'product-search').fill('dolip'); await p.getByTestId('product-pick').filter({ hasText: D1000 }).click();
  await id(p, 'pile-lot').focus(); await p.keyboard.type(d1000[0]); await id(p, 'pile-boxes').fill('3');
  pass(await id(p, 'pile-go').isDisabled(), 'a label the reader typed in the lot field is no lot');
  await id(p, 'pile-lot').fill('L7'); await id(p, 'pile-expiry').pressSequentially('112026');
  pass(await id(p, 'pile-expiry').inputValue() === '11/2026', 'the date is typed as on the box');
  await id(p, 'pile-boxes').fill('151'); pass(await id(p, 'pile-go').isDisabled() && /At most 150/.test(await text(p, 'tag-link')), 'too many boxes for one pile');
  await id(p, 'pile-boxes').fill('4'); await id(p, 'pile-go').click(); await id(p, 'pile-read').waitFor();
  await frenchGun(p, [...d1000, amox[0]]);
  pass(await says(p, 'pile-count', /^3$/) && await says(p, 'pile-others', /1 box .*Amoxicilline/), 'a French keyboard gives the right numbers, and a labelled box next to the pile is left alone');
  await id(p, 'pile-less').click();
  pass(await says(p, 'pile-say', /The count is right/), 'the number of boxes can be corrected');
  await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  pass(await id(p, 'pile-read').isVisible(), 'an Enter from the reader saves nothing');
  await p.keyboard.type(d1000[0] + d1000[1] + '\n');
  pass(await says(p, 'reader-problem', /press Enter after each label/), 'two numbers stuck together: the page says how to set the reader');
  await id(p, 'pile-save').click(); await id(p, 'pile-kept').waitFor();
  await typed(p, D500, 2, d500); await typed(p, VIT, 2, vit);
  await typed(p, SIROP, 1, [tag(500)]);
  pass(await id(p, 'pile').count() === 5, 'five piles are listed');
  await id(p, 'pile-undo').first().click(); await id(p, 'pile-undo-sure').click(); await p.waitForFunction(() => document.querySelectorAll('[data-testid=pile]').length === 4);
  pass(!/Sirop/.test(await text(p, 'piles')), 'a pile kept by mistake is undone, in two clicks');

  console.log('== the count');
  await id(p, 'inventory-back').click(); await id(p, 'count-begin').click(); await id(p, 'counting').waitFor();
  pass(await id(p, 'count-result').isDisabled(), 'no result before anything is read');
  await gun(p, amox.slice(0, 4));
  pass(await says(p, 'count-total', /^4$/) && await says(p, 'count-status', /Amoxicilline/), 'the number goes up, and says what it saw');
  pass(await says(p, 'count-status', /Go to the next shelf/, 9000), 'when it stops, the page says to go on');
  await p.screenshot({ path: 'rfid-count.png', fullPage: true });
  await id(p, 'shelf-next').click();
  pass(await id(p, 'shelf-name').inputValue() === 'Shelf 2', 'the next shelf has its name ready');
  await id(p, 'shelf-name').fill(''); await gun(p, [d500[0]]);
  pass(await id(p, 'shelf-name').isVisible() && await id(p, 'shelf-name').inputValue() === '', 'a label read while naming a shelf is not its name');
  await id(p, 'shelf-name').fill('Fridge'); await id(p, 'shelf-ok').click();
  pass(await text(p, 'count-total') === '4' && /Fridge/.test(await text(p, 'shelf')), 'and it was not counted');
  await id(p, 'reader-field').evaluate((el) => el.focus()); await p.keyboard.insertText(d500[0]);
  pass(await says(p, 'count-total', /^5$/), 'a phone that gives the text and no key is heard too');
  await id(p, 'reader-file').setInputFiles({ name: 'reader.csv', mimeType: 'text/csv', buffer: Buffer.from(`TID;EPC;RSSI\n${'E'.repeat(24)};${d500[1]};-50\n${'D'.repeat(24)};${stranger};-61\n`) });
  pass(await says(p, 'count-total', /^7$/) && await says(p, 'count-nameless', /1 label has no product/), 'the file of a reader is read, and a label with no product is said');
  await id(p, 'reader-file').setInputFiles({ name: 'stock.csv', mimeType: 'text/csv', buffer: Buffer.from('product,qty\nDoliprane,3\n') });
  pass(await says(p, 'reader-problem', /No label in this file/), 'another file is refused');
  api.off = true; await gun(p, d1000);
  pass(await says(p, 'count-status', /3 to send when the connection is back/) && await text(p, 'count-total') === '10', 'no network: the count goes on');
  await id(p, 'count-result').click(); await p.waitForTimeout(400);
  pass(await id(p, 'counting').isVisible() && /Still 3 to send/.test(await text(p, 'counting')) && /Shelf 1\s+4 boxes\s+Fridge\s+6 boxes/.test(await text(p, 'shelves')), 'the result waits for them');
  await p.screenshot({ path: 'rfid-offline.png', fullPage: true });
  await p.waitForTimeout(400); api.off = false; await enter(p);
  await id(p, 'count-resume').waitFor();
  pass(/labels read/.test(await text(p, 'count-open')), 'after a refresh the count is still there: ' + await text(p, 'count-open'));
  await id(p, 'count-resume').click();
  pass(await says(p, 'count-total', /^10$/) && /Fridge/.test(await text(p, 'shelf')), 'with every label and its shelf');
  await id(p, 'count-result').click(); await id(p, 'result').waitFor();

  console.log('== the result');
  const row = (name) => p.getByTestId('result-line').filter({ hasText: name });
  pass(await text(p, 'result-title') === '(3) products to check' && await text(p, 'result-left') === '3' && /Boxes read\s+9$/.test(await text(p, 'result-boxes')) && /Right\s+1 product$/.test(await text(p, 'result-good')), 'three to check, nine boxes read, one product right');
  const amoxRow = await row(AMOX).innerText();
  pass(await row(AMOX).getAttribute('data-state') === 'less' && /Look at the shelf/.test(amoxRow) && await row(AMOX).getByTestId('result-gap').innerText() === '−2' && /Shelf 1/.test(amoxRow), 'Amoxicilline: two fewer, and where to look');
  pass(await row(D500).getAttribute('data-state') === 'by_hand' && !/−38/.test(await row(D500).innerText()) && await row(D500).getByTestId('result-gap').innerText() === '?', 'Doliprane 500: most boxes have no label, so count by hand, and no gap is claimed');
  pass(await row(VIT).getAttribute('data-state') === 'unseen' && /None seen, go and look/.test(await row(VIT).innerText()), 'Vitamin C: none seen, never called missing');
  pass(await row(D1000).count() === 0, 'a right product is not in the way');
  pass(/no product, not counted\s+1$/.test(await text(p, 'result-unknown')) && /2 products on your list have no label yet/.test(await text(p, 'result-nolabel')), 'the label with no product and the products with no label are said');
  const dates = await p.getByTestId('result-date').allInnerTexts();
  pass(dates.length === 2 && /Doliprane 1000[^]*Fridge\s+3 boxes/.test(dates[0]) && /Expired 11\/2026, take out/.test(dates[0]) && /sell first/.test(dates[1]), 'the boxes past their date, with their shelf: ' + dates[0].replace(/\n/g, ' '));
  await p.screenshot({ path: 'rfid-result.png', fullPage: true });

  console.log('== counted by hand');
  await row(D500).getByTestId('hand').fill('many'); await row(D500).getByTestId('hand').press('Enter'); await p.waitForTimeout(200);
  pass(await row(D500).getByTestId('hand').getAttribute('aria-invalid') === 'true', 'a word is no number');
  await row(D500).getByTestId('hand').fill('40'); await row(D500).getByTestId('hand').press('Enter');
  await p.waitForFunction(() => /^\(2\) products to check/.test(document.querySelector('[data-testid=result-title]').innerText), null, { timeout: 5000 });
  pass(await row(D500).getAttribute('data-state') === 'good', 'forty by hand: right');
  await row(VIT).getByTestId('hand').fill('1'); await row(VIT).getByTestId('hand').press('Enter');
  await p.locator('[data-testid=result-line][data-state=less]').filter({ hasText: VIT }).waitFor();
  pass(/Correct your software/.test(await row(VIT).innerText()) && await row(VIT).getByTestId('result-gap').innerText() === '−1', 'one by hand: the software is the one to correct');
  pass(await row(AMOX).getByTestId('software-fix').count() === 0 && await row(D500).getByTestId('software-fix').count() === 0, 'no way to the software before someone looked, nor on a right line');
  await p.evaluate(() => { localStorage.setItem('sentria_software', 'meditect'); window.dispatchEvent(new Event('sentria-software')); });
  pass(await row(VIT).getByTestId('software-open').getAttribute('href') === `https://pharmacie.meditect.com/stocks/produits/liste?query=${encodeURIComponent(VIT)}`, 'the wrong line opens the software on its product');
  await id(p, 'other-search').fill('siro'); await id(p, 'other-pick').first().click(); await id(p, 'other-quantity').fill('4'); await id(p, 'other-save').click();
  await row(SIROP).waitFor(); pass(await row(SIROP).getAttribute('data-state') === 'good', 'a syrup with no label is counted by hand too');
  const [file] = await Promise.all([p.waitForEvent('download'), id(p, 'result-file').click()]);
  const csv = fs.readFileSync(await file.path(), 'utf8');
  pass(csv.charCodeAt(0) === 0xfeff && csv.includes(`"${AMOX}","6","4","","-2","Look at the shelf","Shelf 1"`), 'the list opens in Excel: ' + file.suggestedFilename());
  await id(p, 'result-back').click(); await id(p, 'counting').waitFor();
  pass(await says(p, 'count-total', /^10$/), 'reading can go on');
  await id(p, 'count-result').click(); await id(p, 'result').waitFor();
  await id(p, 'result-finish').click(); await id(p, 'result-finish-sure').click(); await id(p, 'result-done').waitFor();
  pass(await id(p, 'hand').count() === 0 && await id(p, 'result').getAttribute('data-status') === 'closed' && /SentrIA changes nothing there/.test(await text(p, 'result-done')), 'finished: the figures no longer move');
  await p.screenshot({ path: 'rfid-done.png', fullPage: true });
  await id(p, 'inventory-back').click(); await id(p, 'count-past').waitFor();
  pass(/9 boxes, 2 to check/.test(await text(p, 'count-past')), 'it is listed: ' + (await text(p, 'count-past')).replace(/\n/g, ' '));
  await id(p, 'count-see').first().click(); await id(p, 'result').waitFor(); pass(/^\(2\) products to check/.test(await text(p, 'result-title')), 'and opens again');
  pass(await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('sentria_rfid_')).length) === 0, 'nothing is left in the browser');
  await id(p, 'inventory-back').click(); await id(p, 'count-begin').click(); await id(p, 'counting').waitFor(); await id(p, 'inventory-back').click();
  await id(p, 'count-drop').click(); await id(p, 'count-drop-sure').click(); await id(p, 'count-begin').waitFor();
  pass(true, 'a count begun by mistake is deleted, in two clicks');
  pass(!p._errors.length, 'no page errors ' + p._errors.join('|'));

  console.log('== what can be missing');
  { const a = standIn(); a.plan = false; const q = await open({ api: a }); pass(/from the Pro plan/.test(await text(q, 'inventory-problem')), 'a smaller plan is told which one has it'); await q.context().close(); }
  { const a = standIn(); a.persisted = false; const q = await open({ api: a }); pass(await id(q, 'inventory-off').isVisible(), 'before the database is ready: soon, and no button that fails'); await q.context().close(); }
  { const a = standIn(); a.stock = {}; const q = await open({ api: a }); pass(/stock list is missing/.test(await text(q, 'inventory-nolist')), 'no stock list: send it first'); await q.context().close(); }
  { const a = standIn(); a.listDate = day(-3); const q = await open({ api: a }); pass(await id(q, 'list-day').getAttribute('data-old') === 'true' && /look like mistakes/.test(await text(q, 'list-day')), 'an old list: a new one is asked for first'); await q.screenshot({ path: 'rfid-oldlist.png', fullPage: true }); await q.context().close(); }
  { const a = standIn(); a.off = true; const q = await open({ api: a }); pass(/No connection/.test(await text(q, 'inventory-problem')), 'no network says so'); a.off = false; await q.getByRole('button', { name: 'Try again' }).click(); await id(q, 'inventory-home').waitFor(); await q.context().close(); }
  { const a = standIn(); const q = await open({ api: a }); await id(q, 'count-begin').click(); await id(q, 'counting').waitFor(); a.counts[0].closed = new Date().toISOString(); await gun(q, [amox[0]]);
    pass(await says(q, 'count-problem', /already finished or removed, on another device/), 'a count finished on another device says so'); await q.context().close(); }

  console.log('== French, dark, a phone');
  { const q = await open({ lang: 'fr', vw: 390 }); await q.locator('[data-tab=wholesalers]').click(); await q.waitForTimeout(500);
    const [tab, nav] = [await q.locator('[data-tab=wholesalers]').boundingBox(), await id(q, 'view-tabs').boundingBox()];
    pass(tab.x >= nav.x - 1 && tab.x + tab.width <= nav.x + nav.width + 1, 'the open tab is whole on a phone, the fourth one too'); await q.context().close(); }
  for (const [name, set] of [['fr', { lang: 'fr' }], ['dark', { lang: 'fr', theme: 'dark' }], ['390', { lang: 'fr', vw: 390 }], ['390-dark', { vw: 390, theme: 'dark' }]]) {
    const a = standIn(); const add = (product, tags, extra = {}) => { const pile = { id: `p${a.piles.length}`, product, batch: null, expiry: null, boxes: tags.length, scan_id: null, line_key: null, created_at: new Date().toISOString(), ...extra }; a.piles.push(pile); tags.forEach((t) => { a.tags[t] = pile.id; }); };
    add(AMOX, amox, { batch: 'L042B', expiry: day(40) }); add(D1000, d1000, { batch: 'L7', expiry: '2026-11-30' }); add(D500, d500); add(VIT, vit);
    const q = await open({ api: a, ...set }); let wide = await overflow(q);
    const shot = async (what) => { await q.waitForTimeout(250); wide = Math.max(wide, await overflow(q)); await q.screenshot({ path: `rfid-${name}-${what}.png`, fullPage: true }); };
    await shot('home'); await id(q, 'go-link').click(); await id(q, 'scan-open').first().click(); await id(q, 'scan-line').waitFor(); await shot('link');
    await id(q, 'product-search').fill('sirop'); await id(q, 'product-pick').first().click(); await id(q, 'pile-boxes').fill('3'); await id(q, 'pile-go').click(); await gun(q, [tag(700), tag(701), amox[0]]); await id(q, 'pile-others').waitFor(); await id(q, 'reader-help').click(); await shot('pile');
    await id(q, 'inventory-back').click(); await id(q, 'count-begin').click(); await id(q, 'counting').waitFor(); await gun(q, [...amox.slice(0, 4), ...d1000, d500[0], stranger]);
    await says(q, 'count-total', /^9$/); await id(q, 'count-nameless').waitFor(); await shot('count'); await id(q, set.vw ? 'shelf-quick' : 'shelf-next').click(); await shot('shelf');
    if (set.vw) pass(await id(q, 'shelf-name').evaluate(e => { const b = e.getBoundingClientRect(); return e === document.activeElement && b.top >= 0 && b.bottom <= innerHeight; }), `${name}: Next shelf is under the title, and leads to the name of the shelf`); await id(q, 'shelf-ok').click();
    await id(q, 'count-result').click(); await id(q, 'result').waitFor(); await shot('result');
    const words = await q.locator('main').innerText();
    pass(wide <= 0 && !q._errors.length, `${name}: nothing sticks out, no errors ${q._errors.join('|')}`);
    if (set.lang === 'fr') pass(/\(3\) produits à revoir/.test(words) && /Allez voir au rayon/.test(words) && /Périmé 11\/2026, à sortir/.test(words) && !/\b(boxes|labels|reader|shelf|Look|Count)\b/i.test(words), `${name}: all in French`);
    await q.context().close();
  }

  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nAll passed.');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message.slice(0, 900)); process.exit(1); });
