// F-SITEFILE for any wholesaler: its example order file is given once on the Wholesalers tab, a person confirms the columns,
// and "Order" then saves the order in that layout. Only the layout is kept, never the example's lines.
const fs = require('fs');
const { chromium } = require('playwright');
const { LAUNCH } = require('./env');
const { line, opener } = require('./order-setup');
const { openPage } = require('./open-page');
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };
const EXAMPLE = 'Client,Qty,EAN,Product\n"C-42","3","5449000000996","SECRET LINE 1"\n"C-42","9","6118000032052","SECRET LINE 2"\n';
const give = (p, card, text, name = 'example.csv') => card.getByTestId('file-input').setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.isBuffer(text) ? text : Buffer.from(text) });
const ORDER = () => [{ ...line('Paracétamol 500 mg', 6, 21), cip: '3595583', ean: '3400935955838' }, { ...line('Zinc 20 mg', 1, 5), cip: '8054024', ean: null }];
const SITES = (list) => JSON.stringify({ pharmacie: list.map((w, i) => ({ id: `w-${i}`, ...w })) });
const TWO = SITES([{ name: 'Nord', site: 'https://www.nord.test/orders' }, { name: 'U.B.PHAR', site: 'https://www.ubphar.com' }]);

(async () => {
  const b = await chromium.launch(LAUNCH);
  const open = opener(b);
  const fr = (lang) => (lang === 'fr' ? ['Grossistes', 'À commander'] : ['Wholesalers', 'What to order']);
  const card = (p, n) => p.getByTestId('wholesaler-row').nth(n);
  const kinds = (c) => c.getByTestId('file-kind').evaluateAll((e) => e.map((x) => x.value).join());
  const stored = (p) => p.evaluate(() => localStorage.getItem('sentria_wholesalers'));

  await Promise.all([
    async () => { // the whole way, two wholesalers
      const { p, ctx } = await open({ names: [], order: ORDER(), sites: TWO });
      await ctx.route(/nord\.test|ubphar\.com/, (r) => r.fulfill({ contentType: 'text/html', body: '<p>site</p>' }));
      await openPage(p, 'Wholesalers'); await p.waitForTimeout(500);
      pass(await card(p, 1).getByTestId('file-ready').count() === 1 && await card(p, 1).getByTestId('file-add').count() === 0, 'U.B.PHAR is ready without an example');
      await give(p, card(p, 0), Buffer.from([0x50, 0x4b, 3, 4, 0, 0]), 'order.xlsx'); await p.waitForTimeout(200);
      pass(/Excel/.test(await card(p, 0).getByTestId('file-problem').innerText()) && await card(p, 0).getByTestId('file-columns').count() === 0, 'an Excel file: it says what to take instead');
      await give(p, card(p, 0), EXAMPLE); await p.waitForTimeout(200);
      pass(await kinds(card(p, 0)) === 'empty,qty,long,name' && /Example: C-42/.test(await card(p, 0).innerText()) && await card(p, 0).getByTestId('file-problem').count() === 0, 'the columns are found, and shown with an example ' + await kinds(card(p, 0)));
      pass(!/columns/.test(await stored(p)), 'nothing is saved before the person says it is right');
      const pick = (at, v) => card(p, 0).getByTestId('file-kind').nth(at).selectOption(v);
      await pick(2, 'empty');
      pass(await card(p, 0).getByTestId('file-right').isDisabled() && /code/.test(await card(p, 0).getByTestId('file-incomplete').innerText()), 'without a code it cannot be confirmed, and it says why');
      await pick(2, 'long'); await pick(0, 'same'); await p.screenshot({ path: 'orderfile-columns.png', fullPage: true });
      await card(p, 0).getByTestId('file-right').click(); await p.waitForTimeout(300);
      const kept = await stored(p);
      pass(await card(p, 0).getByTestId('file-ready').count() === 1 && /"same":"C-42"/.test(kept) && !/SECRET|5449000000996/.test(kept), 'confirmed: the layout is saved, not the lines of the example');
      await p.reload(); await p.waitForTimeout(1500); await openPage(p, 'Wholesalers'); await p.waitForTimeout(500);
      pass(await card(p, 0).getByTestId('file-ready').count() === 1, 'a reload keeps it');

      await openPage(p, 'What to order'); await p.waitForTimeout(600); await p.getByTestId('order-split').click(); await p.waitForTimeout(300);
      const cart = p.locator('[data-testid=order-cart][aria-label="Nord"]');
      const [tab, file] = await Promise.all([ctx.waitForEvent('page'), p.waitForEvent('download'), cart.getByTestId('cart-order').click()]);
      const text = fs.readFileSync(await file.path(), 'utf8');
      pass(text === 'Client,Qty,EAN,Product\n"C-42",15,3400935955838,"Paracetamol 500 mg"\n' && /^sentria-nord-.*\.csv$/.test(file.suggestedFilename()), 'Order saves the order in that wholesaler\'s own layout ' + JSON.stringify(text));
      const says = await cart.getByTestId('site-file').innerText();
      pass(tab.url() === 'https://www.nord.test/orders' && /find where to load an order file/.test(says) && !/Ajouter au panier|Télécharger/.test(says) && /Zinc/.test(await cart.getByTestId('site-file-missing').innerText()), 'its site opens, with steps that name no button nobody has seen, and what has no code');
      pass(!p._errors.length, 'no page errors ' + p._errors.join('|')); await ctx.close(); },

    async () => { // one wholesaler, no website: the file is sent another way; then the layout is taken away
      const file = { sep: ';', letters: 'ascii', crlf: false, ext: 'csv', quoted: false, head: false, columns: [{ title: '', kind: 'short' }, { title: '', kind: 'qty' }] };
      const { p, ctx } = await open({ names: [], order: ORDER(), sites: SITES([{ name: 'Sud', site: null, file }]) });
      const [saved] = await Promise.all([p.waitForEvent('download'), p.getByTestId('order-site').click()]);
      pass(fs.readFileSync(await saved.path(), 'utf8') === '3595583;15\n8054024;4\n' && /Send the file sentria-sud-.* to your wholesaler/.test(await p.getByTestId('site-file').innerText()), 'without a website: the file, to send');
      await openPage(p, 'Wholesalers'); await p.waitForTimeout(500); await card(p, 0).getByTestId('file-forget').click(); await p.waitForTimeout(200);
      pass(await card(p, 0).getByTestId('file-add').count() === 1 && /"file":null/.test(await stored(p)), 'Remove takes the layout away');
      await ctx.close(); },

    ...[['fr', 1440, 'light'], ['fr-dark', 1440, 'dark'], ['fr-390', 390, 'light'], ['fr-390-dark', 390, 'dark']].map(([name, vw, theme]) => async () => {
      const { p, ctx } = await open({ names: [], order: ORDER(), sites: TWO, lang: 'fr', vw, theme });
      if (vw < 1024) { await p.getByRole('button', { name: /menu/i }).first().click(); await p.waitForTimeout(400); }
      await openPage(p, fr('fr')[0]); await p.waitForTimeout(500); await give(p, card(p, 0), EXAMPLE); await p.waitForTimeout(300);
      const t = await p.locator('main').innerText();
      const [over, small] = await p.evaluate(() => { const m = document.querySelector('main'); const all = [...m.querySelectorAll('[data-testid=file-columns] *')]; return [Math.max(m.scrollWidth - m.clientWidth, ...all.map((e) => e.getBoundingClientRect().right - m.getBoundingClientRect().right)), all.filter((e) => /^(BUTTON|SELECT)$/.test(e.tagName) && e.getBoundingClientRect().height < 44).length]; });
      pass(/Est-ce juste/.test(t) && /Fichier de commande prêt/.test(t) && !/\b(right|Example|Leave|Order file)\b/.test(t) && over <= 0 && small === 0 && !p._errors.length, `${name}: in French, nothing sticks out (${Math.round(over)}), every control is big enough (${small})`);
      await p.screenshot({ path: `orderfile-${name}.png`, fullPage: true }); await ctx.close(); }),
  ].map((run) => run().catch((e) => pass(false, e.message.slice(0, 600)))));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nAll good');
  process.exit(fails ? 1 : 0);
})();
