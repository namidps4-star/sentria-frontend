// F-SITEFILE: "Order" at a wholesaler whose site takes an order file. Without the Chrome helper the file is saved and the
// steps are said; with it (chrome-helper/) the file goes through the site's own form. The site here is a stand-in for
// www.ubphar.com: nothing reaches the real one. SITE_HTML and SITE_JS point at a saved page and its scripts, to try those.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { LAUNCH } = require('./env');
const { helper } = require('./helper-setup');
const { line, opener } = require('./order-setup');
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };
const HEAD = 'Code Article;Code CIP;Nom;Quantité';
const SITES = JSON.stringify({ pharmacie: [{ id: 'w-0', name: 'U.B.PHAR', site: 'https://www.ubphar.com' }, { id: 'w-1', name: 'GAPOB', site: 'https://www.gapob.test' }] });
const ORDER = () => [{ ...line('Amoxicilline 500 mg; gélules', 0, 14), cip: '8054024' }, { ...line('Paracétamol 500 mg', 6, 21), cip: '3595583' }, { ...line('Sels de réhydratation', 4, 14), cip: null }];

const FORM = `<div id="files"></div><span id="FakeInput"><span></span><input id="filesUpload" type="file" name="files[]"></span>
<form id="order-loaded" action="/order_loaded/" method="post"><input type="hidden" name="orders-file"></form>
<script>document.querySelector('#filesUpload').addEventListener('change', (e) => { const f = e.target.files[0]; const b = document.createElement('button'); b.id = 'send'; b.textContent = 'Télécharger'; document.querySelector('#files').append(b);
b.onclick = async () => { await fetch('/UploadHandler/', { method: 'POST', headers: { 'x-name': f.name }, body: await f.arrayBuffer() }); document.querySelector('[name=orders-file]').value = f.name; document.querySelector('#order-loaded').submit(); }; });</script>`;

/** The wholesaler's site. `got` keeps what it was sent; `signed` and `inCart` are what it knows of the visitor. */
async function site(ctx, { signed = true, inCart = 0, form = FORM } = {}) {
  const s = { signed, got: [], seen: [], sent: 0 };
  const page = (body) => `<!doctype html><html lang="fr"><meta charset="utf-8"><body><a href="/panier/"><span class="item-count">${inCart}</span></a>${s.signed ? '<a href="https://www.ubphar.com/deconnexion/">Déconnexion</a>' : ''}${body}</body></html>`;
  await ctx.route(/ubphar\.com\//, async (r) => {
    const q = r.request(); const at = new URL(q.url()).pathname; const html = (body) => r.fulfill({ contentType: 'text/html; charset=utf-8', body });
    if (q.isNavigationRequest()) s.seen.push(at);
    if (at === '/UploadHandler/') { s.got.push(q.postDataBuffer()); return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ files: [{ name: 'order.csv' }] }) }); }
    if (/confirm|valid/i.test(at)) s.sent += 1;
    if (at.endsWith('.js') || at.endsWith('.download')) { const file = process.env.SITE_JS && path.join(process.env.SITE_JS, path.basename(at).replace('.download', '')); return file && fs.existsSync(file) ? r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(file) }) : r.fulfill({ status: 404, body: '' }); }
    if (!s.signed) return html(page('<h1>Connexion</h1>'));
    if (at === '/recherche/') return process.env.SITE_HTML ? r.fulfill({ contentType: 'text/html; charset=windows-1252', body: fs.readFileSync(process.env.SITE_HTML) }) : html(page(form));
    return html(page(at === '/order_loaded/' ? '<h1>Panier téléchargé</h1><form action="/confirm/"><button>Ajouter au panier</button></form>' : '<h1>Accueil</h1>'));
  });
  return s;
}

const withHelper = (set) => helper({ order: ORDER(), sites: SITES, lang: set?.lang ?? 'en', cart: 'U.B.PHAR', site: (ctx) => site(ctx, set) });
const note = (page) => page.locator('#sentria-note section');
const rows = (buffer) => { const t = buffer.toString('latin1'); return t.slice(t.indexOf('Code Article')).split('\r\n').slice(0, 3); };
const WANT = [HEAD, ';8054024;Amoxicilline 500 mg gélules;14', ';3595583;Paracétamol 500 mg;15'];
const order = async (t) => (await Promise.all([t.ctx.waitForEvent('page'), t.cart.getByTestId('cart-order').click()]))[0];

(async () => {
  const b = await chromium.launch(LAUNCH);
  const runs = [
    async () => { // no helper: the file, and the steps
      let s; const { p, ctx } = await opener({ newContext: async (o) => { const c = await b.newContext(o); s = await site(c); return c; } })({ names: [], order: ORDER(), sites: SITES });
      await p.getByTestId('order-split').click(); await p.waitForTimeout(300);
      const cart = p.locator('[data-testid=order-cart][aria-label="U.B.PHAR"]');
      const [tab, file] = await Promise.all([ctx.waitForEvent('page'), p.waitForEvent('download'), cart.getByTestId('cart-order').click()]);
      await tab.waitForLoadState();
      const text = fs.readFileSync(await file.path());
      pass(/^sentria-ubphar-\d{4}-\d\d-\d\d\.csv$/.test(file.suggestedFilename()) && JSON.stringify(rows(text)) === JSON.stringify(WANT) && text.includes(0xe9) && !text.includes(0xc3), 'Order saves the file the site takes: code, name, boxes, in its own alphabet');
      pass(tab.url() === 'https://www.ubphar.com/recherche/' && s.got.length === 0, 'and opens the page of the site that takes it');
      const says = await cart.getByTestId('site-file').innerText();
      pass(/Télécharger une commande/.test(says) && /red “Télécharger” button/.test(says) && says.includes(file.suggestedFilename()) && /red cross/.test(says) && /Ajouter au panier/.test(says), 'the cart says the steps, up to the button that fills the cart');
      pass(/Sels de réhydratation/.test(await cart.getByTestId('site-file-missing').innerText()) && !text.toString('latin1').includes('Sels'), 'a product without a code is named, and is not in the file');
      const [again] = await Promise.all([p.waitForEvent('download'), cart.getByTestId('cart-download').click()]);
      pass(again.suggestedFilename() === file.suggestedFilename(), 'the download button gives the same file');
      pass(!p._errors.length, 'no page errors ' + p._errors.join('|')); await p.screenshot({ path: 'carthelper-steps.png' }); await ctx.close(); },

    async () => { // the try on a test link: the pharmacy's own wholesalers, real products, one box each
      const t = await withHelper({}); const try_ = t.p.getByRole('button', { name: 'Try: my wholesalers' }); await try_.click(); await t.p.waitForTimeout(400);
      pass(/cart are real/.test(await t.p.getByTestId('example-bar').innerText()), 'the try says that the site and its cart are real');
      await t.p.getByTestId('order-split').click(); await t.p.waitForTimeout(300); await t.p.screenshot({ path: 'carthelper-try.png' });
      const [tab] = await Promise.all([t.ctx.waitForEvent('page'), t.cart.getByTestId('cart-order').click()]); await tab.waitForURL('**/order_loaded/', { timeout: 15000 });
      const got = rows(t.s.got[0]); pass(t.s.got.length === 1 && got[1] === ';3189363;ASPEGIC 100 20 SACHETS NOUR.;1' && t.s.sent === 0, 'the add-on gives it to the site, and confirms nothing: ' + got[1]);
      await t.p.bringToFront(); await t.cart.getByTestId('cart-done').click(); await t.p.waitForTimeout(400); pass(!t.p._marks.length && !t.p._facts.length && !t.p._errors.length, 'nothing of it is saved in SentrIA ' + t.p._errors); await t.close();
      const { p, ctx } = await opener(b)({ names: [], order: ORDER(), sites: '{}', lang: 'fr', vw: 390, theme: 'dark' }); await p.getByRole('button', { name: 'Essai : mes grossistes' }).click(); await p.waitForTimeout(400);
      pass(/Ajouter le site de votre grossiste/.test(await p.locator('main').innerText()) && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'with no wholesaler yet it asks for one'); await p.screenshot({ path: 'carthelper-try-fr.png' }); await ctx.close(); },

    async () => { // a phone has no helper: the file and the steps, in French and dark
      const { p, ctx } = await opener({ newContext: async (o) => { const c = await b.newContext(o); await site(c); return c; } })({ names: [], order: ORDER(), sites: SITES, lang: 'fr', vw: 390, theme: 'dark' });
      await p.getByTestId('order-split').click(); await p.waitForTimeout(300);
      const cart = p.locator('[data-testid=order-cart][aria-label="U.B.PHAR"]');
      await Promise.all([ctx.waitForEvent('page'), p.waitForEvent('download'), cart.getByTestId('cart-order').click()]);
      const says = await cart.getByTestId('site-file').innerText(); await cart.getByTestId('site-file').scrollIntoViewIfNeeded();
      const over = await p.evaluate(() => { const m = document.querySelector('main'); return m.scrollWidth - m.clientWidth; });
      pass(/Choisissez le fichier/.test(says) && /Sans code/.test(says) && !/\b(Choose|Check|No code)\b/.test(says) && over <= 0, `phone, French, dark: the steps fit (${over})`);
      await p.screenshot({ path: 'carthelper-390.png' }); await ctx.close(); },

    async () => { // the helper, signed in
      const t = await withHelper(); const tab = await order(t);
      await tab.waitForURL('**/order_loaded/', { timeout: 15000 }); await note(tab).waitFor();
      pass(t.s.got.length === 1 && JSON.stringify(rows(t.s.got[0])) === JSON.stringify(WANT), 'with the helper: the site gets the file by itself, once ' + JSON.stringify(t.s.got[0] && rows(t.s.got[0])));
      const says = await note(tab).innerText();
      pass(/2 products given to the site/.test(says) && /send the order yourself/.test(says) && /Sels de réhydratation/.test(says), 'it says what went in and what did not');
      pass(t.s.sent === 0 && t.s.seen.at(-1) === '/order_loaded/', 'it stops at the list: the person presses the button');
      pass(/SentrIA loads the list/.test(await t.cart.getByTestId('site-file').innerText()), 'and SentrIA says the list loads itself, without steps');
      await tab.screenshot({ path: 'carthelper-cart.png' });
      await tab.goto('https://www.ubphar.com/recherche/'); await tab.waitForTimeout(2500);
      pass(t.s.got.length === 1, 'the page opened again does not order twice'); await t.close(); },

    async () => { // signed out first
      const t = await withHelper({ signed: false, lang: 'fr' }); const tab = await order(t); await note(tab).waitFor();
      pass(/Connectez-vous/.test(await note(tab).innerText()) && t.s.got.length === 0, 'signed out: it asks to sign in, and waits');
      t.s.signed = true; await tab.goto('https://www.ubphar.com/account_home/'); await tab.waitForURL('**/order_loaded/', { timeout: 15000 });
      pass(t.s.got.length === 1, 'signed in: the order goes on by itself'); await t.close(); },

    async () => { // something in the cart already
      if (process.env.SITE_HTML) return;
      const t = await withHelper({ inCart: 3 }); const tab = await order(t); await note(tab).getByRole('button').first().waitFor();
      pass(/already products/.test(await note(tab).innerText()) && t.s.got.length === 0, 'a cart that is not empty: it asks first');
      await note(tab).getByRole('button', { name: 'No' }).click(); await tab.waitForTimeout(400); await tab.reload(); await tab.waitForTimeout(2200);
      pass(t.s.got.length === 0 && await note(tab).count() === 0, 'No: the order is dropped'); await t.close(); },

    async () => { // the site changed, and a page that hands over something else
      if (process.env.SITE_HTML) return;
      const t = await withHelper({ form: '<h1>New look</h1>' }); const tab = await order(t);
      await note(tab).filter({ hasText: 'could not be loaded' }).waitFor({ timeout: 15000 });
      pass(t.s.got.length === 0, 'the form is gone: it says so');
      for (const text of [`${HEAD}\r\n;8054024;A;5\r\n;;No code;5\r\n`, `${HEAD}\r\n;8054024;A;0\r\n`, `${HEAD}\r\n`, 'x'])
        await t.p.evaluate((v) => window.postMessage({ type: 'sentria-cart', page: 'https://www.ubphar.com/recherche/', name: 'sentria-ubphar-1.csv', letters: 'latin1', count: Math.max(v.trim().split('\r\n').length - 1, 1), missing: [], text: v }, location.origin), text);
      await t.p.waitForTimeout(300); await tab.reload(); await tab.waitForTimeout(2200);
      pass(await note(tab).count() === 0, 'a line without a code, no boxes or an empty file is refused'); await t.close(); },
  ];
  await Promise.all(runs.map((run) => run().catch((e) => pass(false, e.message.slice(0, 600)))));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nAll good');
  process.exit(fails ? 1 : 0);
})();
