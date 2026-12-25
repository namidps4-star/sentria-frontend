// PH-SCAN: a delivery scanned with a phone. Two browsers: the computer shows a square code and a growing list, the phone
// reads boxes through a (fake) camera that plays real codes: a medicine's square with its lot and date, then a long
// barcode. Then the naming, a dead network, the finish, the check, the refusals, French, dark and 390 px.
//   E2E_API=http://localhost:8000 sends the calls to a running backend instead of the stand-in below.
const fs = require('fs'), os = require('os'), path = require('path');
const { LAUNCH, APP_URL } = require('./env');
const { openPage } = require('./open-page');
const { chromium } = require('playwright');
const { signedIn } = require('./auth-mock');
const W = require('zxing-wasm/writer'), R = require('zxing-wasm/reader');
const dist = name => fs.readFileSync(path.join(path.dirname(require.resolve(`zxing-wasm/${name}`)), '..', '..', name, `zxing_${name}.wasm`));
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };

const MED = '3400936000001', SYRUP = '6118000032052', FPS = 2, VW = 960, VH = 540;

/** A camera film: each scene is a code in the middle of a grey table, or nothing. Written as raw y4m, which Chromium plays in a loop. */
async function film(file, scenes) {
  W.prepareZXingModule({ overrides: { wasmBinary: dist('writer').buffer } });
  const out = [Buffer.from(`YUV4MPEG2 W${VW} H${VH} F${FPS}:1 Ip A1:1 C420jpeg\n`)];
  for (const { text, format, gs1, seconds } of scenes) {
    const y = Buffer.alloc(VW * VH, 150);
    if (text) {
      const { symbol, error } = await W.writeBarcode(text, { format, ...(gs1 ? { options: 'gs1' } : {}) });
      if (error) throw new Error(error);
      const bars = format === 'EAN13', unit = bars ? 3 : 8, tall = bars ? 130 : symbol.height * unit, wide = symbol.width * unit;
      const x0 = (VW - wide) >> 1, y0 = (VH - tall) >> 1;
      for (let r = y0 - 40; r < y0 + tall + 40; r++) y.fill(240, r * VW + x0 - 40, r * VW + x0 + wide + 40);
      for (let r = 0; r < tall; r++) for (let c = 0; c < wide; c++) if (symbol.data[(bars ? 0 : Math.floor(r / unit) * symbol.width) + Math.floor(c / unit)] === 0) y[(y0 + r) * VW + x0 + c] = 15;
    }
    const frame = Buffer.concat([Buffer.from('FRAME\n'), y, Buffer.alloc((VW * VH) / 2, 128)]);
    for (let i = 0; i < seconds * FPS; i++) out.push(frame);
  }
  fs.writeFileSync(file, Buffer.concat(out));
}

/** The API, small: one company, one scan at a time. */
function standIn() {
  const s = { scans: [], names: {}, stock: ['Doliprane 1000 mg', 'Doliprane 500 mg', 'Sirop Laprophan'], calls: [], off: false, plan: true, persisted: true, checked: [] };
  s.answer = (method, p, q, body, headers) => {
    const scan = s.scans.find(x => x.token === headers['x-scan-token']);
    const view = x => ({ id: x.id, status: x.closed ? 'closed' : x.joined ? 'scanning' : 'waiting', created_at: x.at, lines: x.lines });
    if (p === '/scans' && !s.plan) return [403, { error_code: 'plan_required' }];
    if (p === '/scans' && method === 'POST') { const x = { id: `scan-${s.scans.length + 1}`, token: `KEY${s.scans.length + 1}`.padEnd(43, 'k'), at: new Date().toISOString(), lines: [], lang: body.lang }; s.scans.push(x); return [200, { id: x.id, token: x.token }]; }
    if (p === '/scans') return [200, { persisted: s.persisted, scans: s.scans.filter(x => x.lines.length).map(x => ({ ...view(x), lines: x.lines.length, boxes: x.lines.reduce((n, l) => n + l.quantity, 0) })) }];
    const one = p.match(/^\/scans\/([^/]+)(\/close)?$/);
    if (one) { const x = s.scans.find(y => y.id === one[1]); if (one[2]) x.closed = true; return [200, view(x)]; }
    if (!scan) return [404, { error_code: 'scan_unknown' }];
    if (scan.closed) return [410, { error_code: 'scan_closed' }];
    if (p === '/scan/join') { scan.joined = true; return [200, { lang: scan.lang, lines: scan.lines }]; }
    if (p === '/scan/products') return [200, { products: q.get('code') ? [s.names[q.get('code')]].filter(Boolean) : s.stock.filter(n => n.toLowerCase().includes(q.get('q').toLowerCase())) }];
    if (p === '/scan/name') { s.names[body.code] = body.product; scan.lines.forEach(l => { if (l.code === body.code) l.product = body.product; }); return [200, body]; }
    if (p === '/scan/read') { s.shots = (s.shots || 0) + 1; return s.reads?.shift() ?? [404, { detail: 'Not Found' }]; }
    if (p === '/scan/finish') { scan.closed = true; return [200, { status: 'closed' }]; }
    if (p === '/scan/lines') {
      for (const l of body.lines) { scan.lines = scan.lines.filter(x => x.line_key !== l.line_key || l.quantity); const had = scan.lines.find(x => x.line_key === l.line_key); if (had) Object.assign(had, l); else if (l.quantity) scan.lines.push({ ...l, product: s.names[l.code] ?? null }); }
      return [200, { saved: body.lines.map(l => l.line_key), products: s.names }];
    }
    return [404, {}];
  };
  return s;
}

(async () => {
  const movie = path.join(os.tmpdir(), `sentria-scan-${process.pid}.y4m`);
  await film(movie, [
    { text: `(01)0${MED}(17)290200(10)L042B`, format: 'DataMatrix', gs1: true, seconds: 3 }, { seconds: 2.5 },
    { text: SYRUP, format: 'EAN13', seconds: 3 }, { seconds: 2.5 },
  ]);
  const desk = await chromium.launch(LAUNCH);
  const mobile = await chromium.launch({ ...LAUNCH, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${movie}`] });
  const blocked = await chromium.launch({ ...LAUNCH, args: ['--use-fake-device-for-media-stream', '--deny-permission-prompts'] });
  let api = standIn();
  const real = process.env.E2E_API;

  const wire = async (p) => {
    p._errs = []; p.on('pageerror', e => p._errs.push(e.message));
    await p.route(/onrender\.com\//, async r => {
      const req = r.request(), u = new URL(req.url()), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (req.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { ...cors, 'access-control-allow-headers': 'authorization, content-type, x-scan-token' } });
      const send = (status, body) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
      const mine = /^\/(scans?|receiving)(\/|$)/.test(u.pathname);
      if (mine) api.calls.push({ method: req.method(), path: u.pathname, url: u.href, headers: req.headers(), body: req.postData() });
      if (api.off && u.pathname.startsWith('/scan/')) return r.abort('internetdisconnected');
      if (mine && real) { const headers = { ...req.headers() }; if (headers.authorization) headers.authorization = 'Bearer tok-boss'; delete headers.origin; const a = await fetch(real + u.pathname + u.search.replace(/site_id=s1/, ''), { method: req.method(), headers: Object.fromEntries(Object.entries(headers).filter(([k]) => !['host', 'content-length'].includes(k))), body: req.postDataBuffer() ? (u.pathname === '/scans' ? JSON.stringify({ lang: JSON.parse(req.postData()).lang }) : req.postDataBuffer()) : undefined }); return send(a.status, await a.json()); }
      if (u.pathname === '/receiving/check') { api.checked.push(req.postData()); return send(200, { success: true, rows: 2, clean: 1, items: [{ id: '1:x', row: 3, flag: 'nodate', product: 'Sirop Laprophan', batch: '?', expiry: '', message: 'm', action: 'a' }], table: [{ row: 2, product: 'Doliprane 1000 mg', batch: 'L042B', expiry: '2029-02-28', quantity: '13', unit_cost: '', flag: null, item: null, bad: [] }, { row: 3, product: 'Sirop Laprophan', batch: '', expiry: '', quantity: '2', unit_cost: '', flag: 'nodate', item: '1:x', bad: ['batch', 'expiry'] }] }); }
      if (mine) return send(...api.answer(req.method(), u.pathname, u.searchParams, /json/.test(req.headers()['content-type'] || '') ? JSON.parse(req.postData()) : null, req.headers()));
      if (u.pathname === '/alerts') return send(200, []);
      if (u.pathname === '/sites') return send(200, { sites: [{ id: 's1', name: 'Cotonou', location: 'Cotonou, Bénin' }], persisted: true, max_sites: 50 });
      return send(200, { recommendations: [], assignments: [], contractors: [] });
    });
  };
  const computer = async ({ lang = 'en', theme = 'light', vw = 1440, touch = false, browser = desk } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: vw, height: 900 }, locale: 'en-US', hasTouch: touch, isMobile: touch });
    const p = await ctx.newPage(); await wire(p);
    await p.addInitScript(ls => { if (location.pathname === '/' && !sessionStorage.x) { sessionStorage.x = 1; Object.entries(ls).forEach(([k, v]) => localStorage.setItem(k, v)); } }, { sentria_language: lang, sentria_theme: theme, sentria_onboarded: 'true', sentria_company_name: 'Atlantis', sentria_sector: 'health', sentria_sectors: '["health"]', sentria_business_type: 'pharmacie' });
    await signedIn(p, 'u', 'a@b.c', { plan: 'pro' }); await p.goto(APP_URL); await p.waitForTimeout(1500);
    if (vw < 1024) { await p.getByRole('button', { name: /menu/i }).first().click(); await p.waitForTimeout(300); }
    await openPage(p, lang === 'fr' ? 'Réception' : 'Receiving check'); await p.waitForTimeout(700);
    return p;
  };
  const phoneAt = async (url, { browser = mobile, theme = 'light', locale = 'en-US' } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale, colorScheme: theme });
    const p = await ctx.newPage(); await wire(p);
    if (theme === 'dark') await p.addInitScript(() => localStorage.setItem('sentria_theme', 'dark'));
    await p.goto(url); await p.waitForTimeout(600);
    return p;
  };
  const overflow = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const readSquare = async p => { R.prepareZXingModule({ overrides: { wasmBinary: dist('reader').buffer } }); return (await R.readBarcodes(await p.getByTestId('scan-square').screenshot(), { formats: ['QRCode'] }))[0]?.text; };
  // The film goes on, so a box can open at any moment: leave it and act on the list.
  const onList = async (p, act) => { for (let i = 0; i < 12; i++) { try { if (await p.getByTestId('scan-cancel').isVisible()) await p.getByTestId('scan-cancel').click({ timeout: 800 }); await act(); return true; } catch { await p.waitForTimeout(250); } } return false; };
  const sheetFor = (p, code) => p.locator(`[data-testid="scan-sheet"][data-code="${code}"], [data-testid="scan-which"]:has-text("${code}")`).waitFor({ timeout: 25000 }).then(() => true, () => false);

  console.log('== the computer shows a code');
  let c = await computer();
  pass(await c.getByTestId('scan-offer').isVisible() && await c.getByTestId('receiving-empty').getByText('Choose a CSV file').isVisible(), 'the scan is offered next to the file');
  await c.screenshot({ path: 'scan-offer.png' });
  await c.getByTestId('scan-begin').click(); await c.getByTestId('scan-square').waitFor();
  const url = await readSquare(c);
  pass(!!url && url.startsWith(`${APP_URL.replace(/\/$/, '')}/scan#`), 'the square on the screen can be read, and opens the scan page: ' + String(url).slice(0, 40));
  pass(!(await c.getByText('Choose a CSV file').isVisible()), 'the file is not offered meanwhile');
  await c.screenshot({ path: 'scan-pair.png' });

  console.log('== the phone reads boxes');
  const p = await phoneAt(url);
  const key = url.split('#')[1];
  pass(await p.getByTestId('scan-start').isVisible() && !p._errs.length, 'the phone needs no sign-in');
  pass(await overflow(p) <= 0, 'nothing sticks out at 390 px');
  await p.screenshot({ path: 'scan-phone-start.png' });
  await c.getByTestId('scan-live').waitFor({ timeout: 10000 }).catch(() => {});
  pass(await c.getByTestId('scan-live').isVisible() && /0\s*box scanned/.test(await c.getByTestId('scan-live-count').innerText()) && await c.getByText('Scan the first box.').isVisible(), 'before the first box the computer says the phone is connected, with 0 boxes scanned');
  await c.screenshot({ path: 'scan-connected.png' });
  await p.getByTestId('scan-start').click();
  pass(await sheetFor(p, MED), 'the camera reads the square code of a box');
  pass(await p.getByTestId('scan-which').isVisible(), 'a box nobody named yet asks which product it is');
  pass(await p.getByTestId('scan-which').getAttribute('data-step') === 'front' && /Show the front of the box/.test(await p.getByTestId('scan-photo-state').innerText()), 'it asks for one photo of the front, with the camera still open');
  await p.screenshot({ path: 'scan-new-box.png' });
  await p.getByTestId('scan-by-hand').click(); await p.getByTestId('scan-search').fill('doli'); await p.getByTestId('scan-pick').first().waitFor();
  pass((await p.getByTestId('scan-pick').allInnerTexts()).includes('Doliprane 1000 mg'), 'it offers the products of the stock list');
  await p.screenshot({ path: 'scan-phone-which.png' });
  await p.getByTestId('scan-pick').filter({ hasText: '1000' }).click();
  pass(await p.getByTestId('scan-lot').innerText() === 'L042B' && await p.getByTestId('scan-expiry').innerText() === '02/2029', 'the lot and the date fill themselves in');
  await p.getByTestId('scan-count').fill('12');
  await p.screenshot({ path: 'scan-phone-sheet.png' });
  await p.getByTestId('scan-save').click();
  pass(/1 line, 12 boxes/.test(await p.getByTestId('scan-totals').innerText()), 'one scan, twelve boxes');
  await c.getByTestId('scan-live-line').filter({ hasText: 'Doliprane' }).waitFor({ timeout: 10000 }).catch(() => {});
  const row = (await c.getByTestId('scan-live-line').innerText()).replace(/\s+/g, ' ');
  pass(/Doliprane 1000 mg L042B 02\/2029 12/.test(row), 'the computer shows it by itself: ' + row);

  pass(await sheetFor(p, SYRUP), 'the long barcode is read too');
  await p.getByTestId('scan-by-hand').click(); await p.getByTestId('scan-search').fill('sirop'); await p.getByTestId('scan-pick').first().click();
  pass(await p.getByTestId('scan-lot-typed').isVisible() && await p.getByTestId('scan-expiry-typed').isVisible(), 'it holds no lot and no date, so they can be copied from the box');
  await p.getByTestId('scan-expiry-typed').fill('0120'); pass(await p.getByTestId('scan-save').isDisabled(), 'half a date cannot be saved');
  await p.getByTestId('scan-expiry-typed').fill('012020'); pass(await p.getByTestId('scan-expired').isVisible(), 'a box already expired says so at once');
  await p.screenshot({ path: 'scan-phone-expired.png' });
  await p.getByTestId('scan-expiry-typed').fill(''); await p.getByTestId('scan-more').click();

  console.log('== the network dies');
  api.off = true;
  await p.getByTestId('scan-save').click(); await p.getByTestId('scan-offline').waitFor({ timeout: 6000 });
  pass(/to send/.test(await p.getByTestId('scan-line').first().innerText()), 'the box is kept on the phone and marked to send');
  await p.screenshot({ path: 'scan-phone-offline.png' });
  api.off = false;
  await p.getByTestId('scan-offline').waitFor({ state: 'detached', timeout: 8000 }).catch(() => {});
  await c.waitForTimeout(3500);
  pass(await c.getByTestId('scan-live-line').count() === 2 && /3 boxes|14 boxes/.test(await c.getByTestId('scan-live-count').innerText()), 'it goes by itself when the network is back: ' + await c.getByTestId('scan-live-count').innerText());
  await c.screenshot({ path: 'scan-live.png' });

  console.log('== the same box again, a refresh, a removal');
  pass(await sheetFor(p, MED) && await p.getByTestId('scan-sheet').isVisible(), 'the same box comes back with its name, nothing to pick');
  pass(/12 already in the list/.test(await p.getByTestId('scan-sheet').innerText()), 'it says twelve are already in the list');
  await p.getByTestId('scan-save').click();
  pass(await p.getByTestId('scan-line').count() === 2 && /15 boxes/.test(await p.getByTestId('scan-totals').innerText()), 'one more is added to the same line');
  await p.reload(); await p.waitForTimeout(700);
  pass(/2 lines, 15 boxes/.test(await p.locator('main').innerText()), 'a refresh loses nothing');
  await p.getByTestId('scan-start').click(); 
  pass(await onList(p, async () => { await p.getByTestId('scan-totals').waitFor({ timeout: 800 }); await p.waitForTimeout(300); await p.screenshot({ path: 'scan-phone-list.png' }); }), 'and the camera starts again after it');
  pass(await onList(p, () => p.getByTestId('scan-remove').first().click({ timeout: 800 })), 'a line can be taken away');
  await c.waitForTimeout(3500);
  pass(await c.getByTestId('scan-live-line').count() === 1, 'and it leaves the computer too');
  const all = api.calls.filter(x => x.path.startsWith('/scan/'));
  pass(all.length > 5 && all.every(x => x.headers['x-scan-token'] === key && !x.url.includes(key) && !x.headers.authorization), 'the key travels in a header only, and no account with it');

  console.log('== the end');
  await onList(p, () => p.getByTestId('scan-finish').click({ timeout: 800 })); await p.getByTestId('scan-done').waitFor({ timeout: 8000 });
  pass(await p.getByTestId('scan-done-line').count() >= 1 && /Doliprane/.test(await p.getByTestId('scan-done-list').innerText()), 'the phone still lists what was scanned after the delivery is done');
  await p.screenshot({ path: 'scan-phone-done.png' });
  await c.getByTestId('receiving').waitFor({ timeout: 10000 });
  pass(real ? await c.getByTestId('receiving-clean').isVisible() : /0 of 1$/.test(await c.getByTestId('receiving-progress').innerText()), 'the check starts by itself on the computer, with the rows to look at');
  if (!real) pass(/"Doliprane 1000 mg","L042B","2029-02-28","13"/.test(api.checked[0]), 'the check gets the lot and the date as read');
  if (!real) pass(await c.getByTestId('scanned-list').isVisible() && await c.getByTestId('scanned-line').count() >= 1 && /Doliprane/.test(await c.getByTestId('scanned-list').innerText()), 'after a scan the computer lists every line that was scanned');
  await c.screenshot({ path: 'scan-checked.png' });
  await c.getByTestId('receiving-new').click();
  pass(await c.getByTestId('scan-offer').waitFor({ timeout: 5000 }).then(() => true, () => false), 'the next delivery is one click away');
  await p.reload(); await p.waitForTimeout(700);
  pass(await p.getByTestId('scan-failed').getAttribute('data-why') === 'scan_closed', 'the phone cannot go on with a finished scan');
  pass(!p._errs.length && !c._errs.length, 'no page errors ' + p._errs.concat(c._errs).join('|'));
  await p.context().close(); await c.context().close();

  if (!real) {
    console.log('== what can go wrong');
    let q = await phoneAt(`${APP_URL}/scan#nope`);
    pass(await q.getByTestId('scan-failed').getAttribute('data-why') === 'scan_unknown', 'a wrong key opens nothing, in plain words'); await q.context().close();
    api = standIn(); api.answer('POST', '/scans', null, { lang: 'fr' }, {});
    q = await phoneAt(`${APP_URL}/scan#${api.scans[0].token}`, { browser: blocked, theme: 'dark' });
    await q.getByTestId('scan-start').click(); await q.getByTestId('scan-camera-problem').waitFor({ timeout: 8000 });
    pass(/bloque la caméra/.test(await q.locator('main').innerText()), "a blocked camera is explained, in the computer's language");
    await q.screenshot({ path: 'scan-phone-blocked-fr-dark.png' }); await q.context().close();

    api = standIn(); api.plan = false; c = await computer();
    await c.getByTestId('scan-begin').click();
    pass(/from the Pro plan/.test(await c.getByTestId('scan-desk-error').innerText()), 'a plan without it says which plan has it'); await c.context().close();
    api = standIn(); api.persisted = false; c = await computer();
    pass(await c.getByTestId('scan-offer').count() === 0 && await c.getByTestId('receiving-empty').isVisible(), 'before the database is ready nothing is offered, the file still works'); await c.context().close();

    console.log('== a photo reads what the bars do not hold');
    api = standIn(); api.answer('POST', '/scans', null, { lang: 'en' }, {}); api.names[MED] = 'Doliprane 1000 mg';
    const seen = (more) => [200, { name: 'SIROP LAPROPHAN 125 ml', names: ['Sirop Laprophan'], batch: null, expiry: null, printed: null, ...more }];
    api.reads = [[422, { error_code: 'photo_unread' }], seen({ batch: '0123' }), seen({ printed: '06/07/2027' }), seen({ name: null, names: [], expiry: '2028-06-15', printed: '15/06/2028' })];
    q = await phoneAt(`${APP_URL}/scan#${api.scans[0].token}`);
    const shoot = async () => { const n = api.shots || 0; await q.getByTestId('scan-photo').click(); for (let i = 0; i < 40 && (api.shots || 0) === n; i++) await q.waitForTimeout(100); await q.waitForTimeout(400); };
    await q.getByTestId('scan-start').click(); pass(await sheetFor(q, MED) && await q.getByTestId('scan-photo').count() === 0, 'the square code gives both: no photo is asked');
    await q.getByTestId('scan-cancel').click(); pass(await sheetFor(q, SYRUP) && await q.getByTestId('scan-photo').isVisible() && /front of the box/.test(await q.getByTestId('scan-photo-state').innerText()), 'the long barcode does not: the camera stays open with one button');
    await q.screenshot({ path: 'scan-photo-aim.png' });
    await shoot(); pass(/Nothing could be read/.test(await q.getByTestId('scan-name-problem').innerText()), 'a bad photo says what to do');
    await shoot(); pass(await q.getByTestId('scan-read-name').innerText() === 'Sirop Laprophan', "a photo offers the stock list's own name, nothing to type");
    pass(/lot 0123/.test(await q.getByTestId('scan-read-found').innerText()), 'and says at once which lot it read, before the name is picked');
    await q.screenshot({ path: 'scan-photo-name.png' });
    pass(/SIROP LAPROPHAN 125 ml/.test(await q.getByTestId('scan-which').innerText()), 'and shows what the box itself says, to compare');
    await q.getByTestId('scan-name-other').click();
    pass(await q.getByTestId('scan-pick').first().innerText() === 'Sirop Laprophan' && await q.getByTestId('scan-search').isVisible(), 'No opens the close names and the search');
    await q.getByTestId('scan-retake').click(); pass(await q.getByTestId('scan-which').getAttribute('data-step') === 'front', 'or the camera again');
    api.reads.unshift(seen({ name: null, names: [], batch: '0123' })); await shoot();
    pass(/Name not read/.test(await q.getByTestId('scan-name-problem').innerText()), 'a photo without the name says so');
    api.reads.unshift(seen({ names: [] })); await shoot();
    pass(/not in your stock list/.test(await q.getByTestId('scan-which').innerText()), 'a name the stock list lacks is said to be so');
    await q.getByTestId('scan-name-other').click(); await q.getByTestId('scan-retake').click();
    api.reads.unshift(seen()); await shoot();
    pass(!api.names[SYRUP], 'nothing is named before the tap');
    await q.getByTestId('scan-name-yes').click();
    pass(await q.getByTestId('scan-remembered').isVisible() && await q.getByTestId('scan-product').innerText() === 'Sirop Laprophan', 'one tap on Yes names it');
    pass(await q.getByTestId('scan-lot-typed').inputValue() === '0123', 'the lot is filled in as printed');
    await shoot(); pass(/06\/07\/2027/.test(await q.getByTestId('scan-read-unsure').innerText()) && await q.getByTestId('scan-expiry-typed').inputValue() === '', 'a date that reads two ways is shown, never guessed');
    const big = await q.evaluate(() => { const c = document.createElement('canvas'); c.width = 4000; c.height = 3000; c.getContext('2d').fillRect(0, 0, 4000, 3000); return c.toDataURL('image/jpeg', 0.5).split(',')[1]; });
    const shots = api.shots; await q.getByTestId('scan-photo-file').setInputFiles({ name: 'IMG.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(big, 'base64') });
    for (let i = 0; i < 60 && api.shots === shots; i++) await q.waitForTimeout(100); await q.waitForTimeout(400);
    pass(await q.getByTestId('scan-read-photo').evaluate(i => i.naturalWidth) === 2400, "a photo from the phone's own camera is read too, at 2400 pixels");
    pass(await q.getByTestId('scan-expiry-typed').inputValue() === '06/2028' && await q.getByTestId('scan-lot-typed').inputValue() === '0123' && await q.getByTestId('scan-photo').count() === 0, 'the next photo adds the date and keeps the lot, then the button goes');
    pass(await q.getByTestId('scan-read-photo').isVisible() && /Compare it with the box/.test(await q.getByTestId('scan-sheet').innerText()) && await overflow(q) <= 0, 'the photo stays beside what was read, to compare');
    await q.screenshot({ path: 'scan-photo-read.png', fullPage: true });
    const shot = api.calls.find(x => x.path === '/scan/read');
    pass(/multipart/.test(shot.headers['content-type']) && !!shot.headers['x-scan-token'] && !shot.headers.authorization, 'the photo goes with the key of the scan, in a header');
    await q.getByTestId('scan-count').fill('5'); await q.getByTestId('scan-save').click(); await q.waitForTimeout(800);
    const kept = api.scans[0].lines[0];
    pass(kept?.batch === '0123' && kept.expiry === '2028-06-15' && kept.quantity === 5, 'the day printed on the box is kept: ' + JSON.stringify(kept));
    if (await sheetFor(q, MED)) await q.getByTestId('scan-cancel').click();
    pass(await sheetFor(q, SYRUP) && await q.getByTestId('scan-product').innerText() === 'Sirop Laprophan' && await q.getByTestId('scan-which').count() === 0 && api.names[SYRUP] === 'Sirop Laprophan', 'the same box again: the name is there by itself'); await shoot();
    pass(/not available/.test(await q.getByTestId('scan-photo-state').innerText()), 'a server without the reader says so, typing still works');
    await q.getByTestId('scan-lot-typed').focus(); await q.waitForTimeout(300);
    pass(await q.getByTestId('scan-photo').count() === 0, 'typing takes the camera out of the way');
    pass(!q._errs.length, 'no page errors ' + q._errs.join('|')); await q.context().close();

    console.log("== Google's reader, where the browser lends it");
    api = standIn(); api.answer('POST', '/scans', null, { lang: 'en' }, {}); api.names['8906067080257'] = 'Litacold 1 g';
    const lent = async (mode) => { const p = await phoneAt(`${APP_URL}/scan#${api.scans[0].token}`); await p.evaluate(m => { window.__asked = 0; window.BarcodeDetector = class { static getSupportedFormats() { return Promise.resolve(['ean_13', 'data_matrix']); } detect(v) { window.__asked++; if (m === 'broken') return Promise.reject(new Error('x')); const at = m === 'aside' ? 0 : v.videoWidth / 2 - 50; return Promise.resolve([{ rawValue: '8906067080257', format: 'ean_13', boundingBox: new DOMRect(at, v.videoHeight / 2 - 20, m === 'aside' ? 10 : 100, 40) }]); } }; }, mode); await p.getByTestId('scan-start').click(); return p; };
    q = await lent('ok'); pass(await sheetFor(q, '8906067080257') && await q.getByTestId('scan-product').innerText() === 'Litacold 1 g', 'what it reads opens the box, with the name the list taught'); await q.context().close();
    q = await lent('aside'); pass(await sheetFor(q, MED), 'a box outside the view is left alone'); await q.context().close();
    q = await lent('broken'); pass(await sheetFor(q, MED) && await q.evaluate(() => window.__asked) === 1, 'when it breaks, ours takes over'); await q.context().close();

    console.log('== a new box with a square code, French, dark');
    api = standIn(); api.answer('POST', '/scans', null, { lang: 'fr' }, {}); api.reads = [seen({ name: 'DOLIPRANE 1000 mg', names: ['Doliprane 1000 mg', 'Doliprane 500 mg'] })];
    q = await phoneAt(`${APP_URL}/scan#${api.scans[0].token}`, { theme: 'dark' }); await q.getByTestId('scan-start').click();
    pass(await sheetFor(q, MED) && /Nouvelle boîte/.test(await q.getByTestId('scan-which').innerText()) && await overflow(q) <= 0, 'its lot and date are known, its name is still asked with a photo');
    await q.screenshot({ path: 'scan-new-box-fr-dark.png' }); await shoot();
    await q.screenshot({ path: 'scan-check-fr-dark.png', fullPage: true }); await q.getByTestId('scan-name-yes').click();
    pass(await q.getByTestId('scan-lot').innerText() === 'L042B' && await q.getByTestId('scan-expiry').innerText() === '02/2029' && !q._errs.length, 'then everything is filled in'); await q.context().close();

    console.log('== on a phone, French, dark: no code to show, straight to the camera');
    api = standIn(); api.names[MED] = 'Doliprane 1000 mg';
    q = await computer({ lang: 'fr', theme: 'dark', vw: 390, touch: true, browser: mobile });
    pass(/Scanner avec ce téléphone/.test(await q.getByTestId('scan-begin').innerText()) && await overflow(q) <= 0, 'the button says so, and nothing sticks out');
    await q.screenshot({ path: 'scan-offer-fr-dark-390.png' });
    await q.getByTestId('scan-begin').click(); await q.getByTestId('scan-start').waitFor({ timeout: 10000 });
    await q.getByTestId('scan-start').click();
    pass(await sheetFor(q, MED), 'the camera works there too: the page was loaded, not swapped');
    pass(await q.getByTestId('scan-product').innerText() === 'Doliprane 1000 mg', 'a product already known needs no naming');
    await q.screenshot({ path: 'scan-phone-sheet-fr-dark.png' });
    await q.getByTestId('scan-save').click(); await q.waitForTimeout(600); await q.context().close();
    c = await computer({ lang: 'fr', theme: 'dark' });
    pass(/1 ligne, 1 boîte/.test(await c.getByTestId('scan-recent').innerText()), 'the computer lists it under the last scans');
    await c.screenshot({ path: 'scan-recent-fr-dark.png' }); await c.context().close();

    const head = async u => (await (await fetch(u)).headers.get('permissions-policy')) || '';
    pass(/camera=\(self\)/.test(await head(`${APP_URL}/scan`)) && /camera=\(\)/.test(await head(APP_URL)), 'the camera is allowed on the scan page and nowhere else');
  }
  await Promise.all([desk.close(), mobile.close(), blocked.close()]); fs.unlinkSync(movie);
  console.log(fails ? `\n${fails} failed` : '\nall passed'); process.exit(fails ? 1 : 0);
})();
