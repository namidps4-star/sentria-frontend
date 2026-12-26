// F-SITEFILE: the Chrome helper at any wholesaler. The first time the person presses the site's own button and the order goes
// in there; after that it goes in by itself. Two made-up sites: one with pages and a form, one that never loads a new page.
// Not tried here: Chrome's own "allow this site" window, which no test can answer.
const fs = require('fs');
const { line } = require('./order-setup');
const { helper } = require('./helper-setup');
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };
const has = (name) => [{ wholesaler: name, has: true, on: '2026-12-01' }];
const ORDER = () => [{ ...line('Paracétamol 500 mg', 6, 21, has('nord')), ean: '3400935955838', cip: null }, { ...line('Zinc 20 mg', 1, 5, has('nord')), ean: null, cip: null }, { ...line('Salts', 0, 7, has('sud')), ean: '6118000032052', cip: null }];
const file = (letters) => ({ sep: ';', letters, crlf: false, ext: 'csv', quoted: false, head: true, columns: [{ title: 'EAN', kind: 'long' }, { title: 'Désignation', kind: 'name' }, { title: 'Qté', kind: 'qty' }] });
const SITES = JSON.stringify({ pharmacie: [{ id: 'a', name: 'Nord', site: 'https://www.nord.test', file: file('utf8') }, { id: 'b', name: 'Sud', site: 'https://sud.test/shop', file: file('latin1') }] });
const WANT = 'EAN;Désignation;Qté\n3400935955838;Paracétamol 500 mg;15\n';

/** Nord: pages, a label over a hidden field, a form that posts. Sud: one page, whose window with the field is made on a click. */
async function both(ctx, set = {}) {
  const s = { signed: true, got: [], seen: [], sud: [], sent: 0, move: '/import', ...set };
  await ctx.route(/\/\/(www\.|login\.)?nord\.test\//, async (r) => {
    const q = r.request(); const u = new URL(q.url()); const html = (body) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><meta charset="utf-8"><body><h1>Nord</h1>${body}` });
    if (q.isNavigationRequest()) s.seen.push(u.pathname);
    if (u.pathname === '/upload') { s.got.push(q.postDataBuffer().toString('utf8')); return html('<h2>Votre liste</h2><form action="/confirm"><button>Confirmer la commande</button></form>'); }
    if (u.pathname === '/confirm') { s.sent += 1; return html('sent'); }
    if (!s.signed) return html('<form><input type="password"></form>');
    if (u.pathname === s.move) return html(`<form><label>Photo <input type="file" name="photo" accept="image/*"></label></form>
      <form id="f" action="/upload" method="post" enctype="multipart/form-data"><label id="pick" style="display:block;margin:40px 0;padding:20px;background:#ddd">Importer une commande<input type="file" name="orderfile" hidden></label></form>
      <script>document.querySelector('[name=orderfile]').addEventListener('change', () => document.querySelector('#f').submit())</script>`);
    return html('<a href="/import">Commande par fichier</a>');
  });
  await ctx.exposeBinding('tookSud', (_, text) => { s.sud.push(text); });
  await ctx.route(/\/\/sud\.test\//, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><meta charset="utf-8"><body><h1>Sud</h1><button id="open">Import</button><script>
    const show = () => { if (document.querySelector('#sudfile')) return; const d = document.createElement('div'); d.innerHTML = '<button id="choose">Choose a file</button><input type="file" id="sudfile" style="display:none"><p id="list"></p>'; document.body.append(d);
    d.querySelector('#choose').onclick = () => d.querySelector('#sudfile').click();
    d.querySelector('#sudfile').onchange = async (e) => { const b = new Uint8Array(await e.target.files[0].arrayBuffer()); d.querySelector('#list').textContent = 'taken'; tookSud(String.fromCharCode(...b)); }; };
    const follow = () => { if (location.hash === '#import') show(); }; addEventListener('hashchange', follow); follow();
    document.querySelector('#open').onclick = () => { location.hash = 'import'; show(); };</script>` }));
  return s;
}
const at = (set = {}, more = {}) => helper({ order: ORDER(), sites: SITES, cart: 'Nord', site: (ctx) => both(ctx, set), allowed: ['nord.test', 'sud.test'], ...more });
const note = (page) => page.locator('#sentria-note section');
const order = async (t, cart = t.cart) => (await Promise.all([t.ctx.waitForEvent('page'), cart.getByTestId('cart-order').click()]))[0];
const again = async (t) => { await t.p.reload(); await t.p.waitForTimeout(1500); const { openPage } = require('./open-page'); await openPage(t.p, 'What to order'); await t.p.waitForTimeout(600); await t.p.getByTestId('order-split').click(); await t.p.waitForTimeout(300); };
const holds = (text) => text.includes(WANT);

const runs = [
  async () => { // pages: shown once, then by itself
    const t = await at(); let downloads = 0; t.p.on('download', () => { downloads += 1; });
    const tab = await order(t); await note(tab).waitFor();
    pass(/press its button/.test(await note(tab).innerText()) && t.s.got.length === 0, 'the first time: it asks to be shown where');
    pass(downloads === 0 && /puts the order in/.test(await t.cart.getByTestId('site-file').innerText()), 'SentrIA says so, and saves no file');
    await tab.getByRole('link', { name: 'Commande par fichier' }).click(); await note(tab).waitFor();
    let window_ = 0; tab.on('filechooser', () => { window_ += 1; });
    await tab.locator('#pick').click(); await tab.waitForURL('**/upload'); await note(tab).waitFor();
    pass(t.s.got.length === 1 && holds(t.s.got[0]) && window_ === 0, 'the site\'s button is pressed: the order goes in, and no file window opens');
    const says = await note(tab).innerText();
    pass(/1 product\./.test(says) && /send the order yourself/.test(says) && /Zinc/.test(says) && t.s.sent === 0, 'it says what is in, what is not, and does not send ');
    await tab.screenshot({ path: 'helperany-done.png' });
    await tab.goto('https://www.nord.test/import'); await tab.waitForTimeout(1200);
    pass(t.s.got.length === 1, 'the page opened again does not order twice'); await tab.close();

    await again(t); const second = await order(t); await second.waitForURL('**/upload', { timeout: 12000 }); await note(second).waitFor();
    pass(t.s.got.length === 2 && holds(t.s.got[1]) && t.s.seen.slice(-3).join() === '/,/import,/upload', 'the next order goes in by itself, with no click on the site ' + t.s.seen.slice(-3));

    await note(second).getByRole('button', { name: 'wrong place' }).click(); await note(second).filter({ hasText: 'press its button' }).waitFor();
    pass(t.s.got.length === 2, '"Wrong place": it forgets, and asks to be shown again');
    const [saved] = await Promise.all([second.waitForEvent('download'), note(second).getByRole('button', { name: 'Save the file' }).click()]);
    pass(fs.readFileSync(await saved.path(), 'utf8') === WANT, 'the file can still be taken by hand');
    await note(second).getByRole('button', { name: 'Not now' }).click(); await second.waitForTimeout(300); await second.goto('https://www.nord.test/import'); await second.waitForTimeout(1200);
    pass(await note(second).count() === 0, '"Not now" drops the order'); await second.close(); await t.close(); },

  async () => { // one page only, its own letters, and two orders at once
    const t = await at(); const sud = t.p.locator('[data-testid=order-cart][aria-label="Sud"]');
    const one = await order(t); const two = await order(t, sud); await Promise.all([note(one).waitFor(), note(two).waitFor()]);
    await two.locator('#open').click(); await two.locator('#choose').click(); await note(two).filter({ hasText: 'has the order file' }).waitFor(); await two.locator('#list', { hasText: 'taken' }).waitFor(); await two.waitForTimeout(200);
    pass(t.s.sud.length === 1 && t.s.sud[0] === 'EAN;Désignation;Qté\n6118000032052;Salts;7\n', 'a site of one page takes it too, in its own letters ' + JSON.stringify(t.s.sud[0]));
    await one.goto('https://www.nord.test/import'); await note(one).waitFor(); await one.locator('#pick').click(); await one.waitForURL('**/upload');
    pass(holds(t.s.got[0]) && !t.s.got[0].includes('Salts'), 'two orders at once: each site gets its own'); await two.close();
    await again(t); const next = await order(t, sud); await note(next).filter({ hasText: 'has the order file' }).waitFor({ timeout: 15000 }); await next.locator('#list', { hasText: 'taken' }).waitFor(); await next.waitForTimeout(200);
    pass(t.s.sud.length === 2 && await next.locator('#list').innerText() === 'taken', 'and by itself the next time'); await t.close(); },

  async () => { // signed out, French; then the site moved the button
    const t = await at({ signed: false }, { lang: 'fr' }); const tab = await order(t); await note(tab).waitFor();
    pass(/Connectez-vous/.test(await note(tab).innerText()), 'signed out: it asks to sign in');
    t.s.signed = true; await tab.goto('https://www.nord.test/import'); await note(tab).filter({ hasText: 'appuyez sur son bouton' }).waitFor();
    await tab.screenshot({ path: 'helperany-ask-fr.png' });
    let window_ = 0; tab.on('filechooser', () => { window_ += 1; }); await tab.locator('[name=photo]').click(); await tab.waitForTimeout(400);
    pass(window_ === 1 && t.s.got.length === 0, 'a field for pictures is left alone');
    await tab.locator('#pick').click(); await tab.waitForURL('**/upload'); await note(tab).waitFor();
    pass(t.s.got.length === 1 && /Vérifiez la liste/.test(await note(tab).innerText()), 'signed in: the order goes on'); await t.close(); },

  async () => { // a site that was not allowed yet
    const t = await at({}, { allowed: [] }); const opened = []; t.ctx.on('page', (x) => opened.push(x)); await t.cart.getByTestId('cart-order').click();
    for (let i = 0; i < 50 && !opened.some((x) => x.url().includes('allow.html')); i++) await t.p.waitForTimeout(100);
    const ask = opened.find((x) => x.url().includes('allow.html')); await ask.locator('#yes', { hasText: 'Allow' }).waitFor();
    const says = await ask.locator('main').innerText(); await ask.screenshot({ path: 'helperany-allow.png' });
    pass(/Put your orders on nord\.test\?/.test(says) && /does not read your password/.test(says), 'the first time at a wholesaler: it asks if this site may be reached');
    const site = opened.find((x) => x.url().includes('nord.test')); await site.waitForTimeout(500);
    pass(await note(site).count() === 0, 'until then nothing of it runs on that site');
    await ask.evaluate(() => { chrome.permissions.request = async (what) => { window.asked = what; return false; }; }); await ask.locator('#yes').click();
    pass(JSON.stringify(await ask.evaluate(() => window.asked)) === '{"origins":["https://*.nord.test/*"]}' && !ask.isClosed(), 'it asks Chrome for that one site, and a no changes nothing');
    await Promise.all([ask.waitForEvent('close'), ask.locator('#no').click()]); pass(true, '"Not now" closes it'); await t.close(); },

  async () => { // what the page hands over is checked
    const t = await at(); const good = { type: 'sentria-cart', page: 'https://www.nord.test', name: 'sentria-nord-1.csv', letters: 'utf8', count: 1, missing: [], text: WANT, lang: 'en' };
    for (const bad of [{ page: 'http://www.nord.test' }, { page: 'javascript:alert(1)' }, { page: 'https://10.0.0.1/' }, { name: 'x.exe' }, { letters: 'x' }, { count: 5 }, { count: 0 }, { text: 7 }, { page: 'https://www.ubphar.com/recherche/' }]) await t.p.evaluate((v) => window.postMessage(v, location.origin), { ...good, ...bad });
    await t.p.waitForTimeout(500); const tab = await t.ctx.newPage(); await tab.goto('https://www.nord.test/import'); await tab.waitForTimeout(1200);
    pass(await note(tab).count() === 0, 'a bad address, name, count or file is refused'); await t.close(); },
];
(async () => {
  await Promise.all(runs.map((run) => run().catch((e) => pass(false, e.message.slice(0, 700)))));
  console.log(fails ? `\n${fails} FAILED` : '\nAll good');
  process.exit(fails ? 1 : 0);
})();
