// F-SOURCE: "Order" on the list opens one cart for each wholesaler. Its button opens the site, then says "I ordered it".
const { chromium } = require('playwright');
const { LAUNCH } = require('./env');
const { line, src, opener, TODAY } = require('./order-setup');
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };

(async () => {
  const b = await chromium.launch(LAUNCH);
  const open = opener(b);
  const cart = (p, name) => p.locator(`[data-testid=order-cart][aria-label="${name}"]`);
  const names = (p) => p.getByTestId('order-cart').evaluateAll((e) => e.map((x) => x.getAttribute('aria-label')).join());
  const says = (p, name) => cart(p, name).innerText();
  const total = (p, name) => cart(p, name).getByTestId('cart-total').innerText();
  const split = async (p) => { await p.getByTestId('order-split').click(); await p.waitForTimeout(300); };
  const line2 = (p, name) => p.getByTestId('cart-line').filter({ hasText: name });
  const six = () => [line('Amoxicillin 250 mg', 0, 14), line('Paracetamol 500 mg', 6, 21), line('Rehydration salts', 4, 14), line('Zinc 20 mg', 1, 5, [src('ubipharm', false), src('gapob', true)]), line('Vitamin C 500 mg', 2, 9, [src('ubipharm', false)]), line('Eye drops 10 ml', 1, 7, [src('promopharma', true)])];

  await Promise.all([
    async () => { // the whole way
      const { p, ctx } = await open({ order: six() });
      pass(await p.getByTestId('order-cart').count() === 0 && await p.getByTestId('order-line').count() === 3, 'the list comes first, without carts');
      await p.getByTestId('order-qty').first().fill('20'); await split(p);
      pass(await names(p) === 'UbiPharm,GAPOB,PromoPharma' && await p.getByTestId('order-line').count() === 0, 'Order: one cart for each wholesaler');
      pass(await total(p, 'UbiPharm') === '45' && await total(p, 'GAPOB') === '11' && await total(p, 'PromoPharma') === '6', 'the numbers typed on the list are the ones in the carts');
      pass(/Get it from GAPOB/.test(await says(p, 'GAPOB')) && /Not found at UbiPharm/.test(await says(p, 'GAPOB')) && !/Get it from/.test(await says(p, 'UbiPharm')), 'the tag, only where the pharmacy found it before');
      pass(await p.evaluate(() => document.activeElement?.tagName) === 'H2', 'the keyboard starts from the title');
      const level = async (id) => new Set(await p.getByTestId(id).evaluateAll((e) => e.map((x) => Math.round(x.getBoundingClientRect().bottom)))).size;
      pass(await level('cart-order') === 1 && await level('cart-total') === 1, 'the buttons and the totals are level');
      await p.screenshot({ path: 'ordercarts.png' });

      const [site] = await Promise.all([ctx.waitForEvent('page'), cart(p, 'UbiPharm').getByTestId('cart-order').click()]);
      pass(await cart(p, 'UbiPharm').getByTestId('cart-reopen').getAttribute('href') === 'https://www.ubipharm.test/order' && p._marks.length === 0, 'Order opens the wholesaler\'s site, and nothing is said to be ordered yet'); await site.close();
      pass(/I ordered it/.test(await says(p, 'UbiPharm')) && await cart(p, 'GAPOB').getByTestId('cart-done').count() === 0, 'the same button now asks if it is done, in that cart only');
      await p.getByTestId('carts-back').click(); await p.waitForTimeout(200); await split(p);
      pass(await cart(p, 'UbiPharm').getByTestId('cart-done').count() === 1, 'a look at the list in between does not forget it');
      await p.screenshot({ path: 'ordercarts-opened.png' });

      p._markStatus = 503; await cart(p, 'UbiPharm').getByTestId('cart-done').click(); await p.waitForTimeout(300);
      pass(/not saved/.test(await p.getByRole('alert').first().innerText()) && await cart(p, 'UbiPharm').getByTestId('cart-done').count() === 1, 'a save that fails says so, and the cart stays as it was');
      p._markStatus = 200; p._marks.length = 0; await cart(p, 'UbiPharm').getByTestId('cart-done').click(); await p.waitForTimeout(300);
      pass(p._marks.length === 1 && p._marks[0].wholesaler === 'UbiPharm' && JSON.stringify(p._marks[0].items.map((i) => i.qty)) === '[20,15,10]', 'I ordered it: only this cart is saved, with its wholesaler');
      pass(/Ordered \d/.test(await says(p, 'UbiPharm')) && await total(p, 'UbiPharm') === '45' && await cart(p, 'UbiPharm').getByTestId('cart-sent').count() === 3 && await total(p, 'GAPOB') === '11', 'the cart stays, as ordered; the others wait');
      await p.screenshot({ path: 'ordercarts-ordered.png' });
      await cart(p, 'UbiPharm').getByTestId('cart-undo').click(); await p.waitForTimeout(300);
      pass(p._marks[1].items.every((i) => i.qty === 0) && !('wholesaler' in p._marks[1]) && await cart(p, 'UbiPharm').getByTestId('cart-line').count() === 3 && await p.getByTestId('cart-tag').count() === 2, 'Undo takes it all back, without a tag for an order that did not happen');
      pass(!p._errors.length, 'no page errors ' + p._errors.join('|')); await ctx.close(); },

    async () => { // not here, out, nowhere
      const { p, ctx } = await open({ order: six() }); await split(p);
      await line2(p, 'Amoxicillin').getByTestId('cart-chip').click(); await p.waitForTimeout(300);
      pass(JSON.stringify(p._facts[0]) === '[{"product":"Amoxicillin 250 mg","wholesaler":"UbiPharm","has":false}]' && await total(p, 'UbiPharm') === '25' && await total(p, 'GAPOB') === '25', 'Not here: it goes to the next cart');
      pass(/order it from GAPOB/.test(await p.getByTestId('order-moved').innerText()), 'and the page says where');
      await p.getByTestId('order-moved').getByRole('button').click(); await p.waitForTimeout(300);
      pass(await total(p, 'UbiPharm') === '39' && await total(p, 'GAPOB') === '11', 'Undo brings it back');
      await line2(p, 'Eye drops').getByTestId('cart-chip').click(); await p.waitForTimeout(300);
      pass(await names(p) === 'UbiPharm,GAPOB' && await total(p, 'UbiPharm') === '45', 'an empty cart goes away');
      for (const n of [0, 1, 2]) { if (n < 2 || await line2(p, 'Vitamin C').getByTestId('cart-chip').innerText() === 'Not here') await line2(p, 'Vitamin C').getByTestId('cart-chip').click(); await p.waitForTimeout(300); }
      pass(await p.getByTestId('carts-nowhere').count() === 1 && /Vitamin C/.test(await p.getByTestId('carts-nowhere').innerText()) && /Not found at UbiPharm, GAPOB, PromoPharma/.test(await p.getByTestId('carts-nowhere').innerText()), 'what nobody had is apart');
      await p.screenshot({ path: 'ordercarts-nowhere.png', fullPage: true });
      await p.getByRole('button', { name: 'Look again Vitamin C 500 mg' }).click(); await p.waitForTimeout(300);
      pass(await p.getByTestId('carts-nowhere').count() === 0 && await cart(p, 'UbiPharm').filter({ hasText: 'Vitamin C' }).count() === 1, 'Look again starts from the first');
      await p.getByRole('checkbox', { name: 'Order Paracetamol 500 mg' }).click();
      pass(!(await p.getByRole('checkbox', { name: 'Order Paracetamol 500 mg' }).isChecked()) && await total(p, 'UbiPharm') === '37', 'the square takes a product out of the cart');
      await cart(p, 'UbiPharm').getByTestId('cart-copy').click(); await p.waitForTimeout(200);
      const copied = await p.evaluate(() => navigator.clipboard.readText());
      pass(/Amoxicillin 250 mg\t14/.test(copied) && !/Paracetamol|Zinc/.test(copied) && /List copied/.test(await says(p, 'UbiPharm')), 'the copy holds this cart, without what is out');
      const [file] = await Promise.all([p.waitForEvent('download'), cart(p, 'UbiPharm').getByTestId('cart-download').click()]);
      pass(/^order-UbiPharm-\d{4}-\d\d-\d\d\.csv$/.test(file.suggestedFilename()), 'the file carries the name of the wholesaler');
      await p.getByTestId('carts-back').click(); await p.waitForTimeout(200);
      pass(!(await p.getByRole('checkbox', { name: 'Order Paracetamol 500 mg' }).isChecked()), 'and the list remembers it is out');
      await p.getByRole('checkbox', { name: 'Order Amoxicillin 250 mg' }).click();
      await p.getByRole('textbox', { name: 'Boxes of Rehydration salts' }).fill('0'); await split(p);
      const salts = p.getByRole('checkbox', { name: 'Order Rehydration salts' }); const was = await salts.isChecked(); await salts.click();
      pass(!was && await salts.isChecked() && await line2(p, 'Rehydration').getByTestId('cart-qty').innerText().then((t) => /^10/.test(t)), 'no boxes is out; ticked again it takes the number SentrIA gave');
      pass(!p._errors.length, 'no page errors ' + p._errors.join('|')); await ctx.close(); },

    async () => { // no website, and orders from before
      const { p, ctx } = await open({ order: [line('Zinc 20 mg', 1, 14, [src('promopharma', true)]), line('Salts', 0, 5, [src('gapob', true)])], on_way: [{ ...line('Ibuprofen 400 mg', 1, 14), ordered: 12, ordered_on: TODAY, wholesaler: 'gapob' }, { ...line('Old one', 1, 14), ordered: 3, ordered_on: TODAY, wholesaler: null }] });
      pass(/Ibuprofen/.test(await p.getByTestId('order-onway').innerText()) && /Old one/.test(await p.getByTestId('order-onway').innerText()), 'the list still shows all that is ordered');
      await split(p);
      pass(/Already|Ordered/.test(await says(p, 'GAPOB')) && await cart(p, 'GAPOB').getByTestId('cart-sent').count() === 1 && await total(p, 'GAPOB') === '5' && !/Old one/.test(await p.locator('main').innerText()), 'what was ordered from GAPOB is in its cart, and not counted again');
      await cart(p, 'PromoPharma').getByTestId('cart-order').click(); await p.waitForTimeout(300);
      pass(ctx.pages().length === 1 && /Zinc 20 mg\t13/.test(await p.evaluate(() => navigator.clipboard.readText())) && /List copied/.test(await says(p, 'PromoPharma')) && await cart(p, 'PromoPharma').getByTestId('cart-done').count() === 1, 'without a website, Order copies the list');
      await cart(p, 'PromoPharma').getByRole('button', { name: 'Add its website' }).click(); await p.waitForTimeout(400);
      pass(await p.getByTestId('wholesaler-name').count() === 3, 'and one tap leads to the place to add it'); await ctx.close(); },

    ...[['fr', { lang: 'fr' }], ['fr-dark', { lang: 'fr', theme: 'dark' }], ['fr-1024', { lang: 'fr', vw: 1024 }], ['fr-390', { lang: 'fr', vw: 390 }], ['fr-390-dark', { lang: 'fr', vw: 390, theme: 'dark' }]].map(([name, set]) => async () => {
      const { p, ctx } = await open({ ...set, order: six() }); await split(p);
      const [site] = await Promise.all([ctx.waitForEvent('page'), cart(p, 'GAPOB').getByTestId('cart-order').click()]); await site.close(); await p.waitForTimeout(200);
      const t = await p.locator('main').innerText();
      const wide = await p.evaluate(() => { const m = document.querySelector('main'); return Math.max(m.scrollWidth - m.clientWidth, ...[...m.querySelectorAll('[data-testid=order-cart] *')].map((e) => e.getBoundingClientRect().right - m.getBoundingClientRect().right)); });
      const small = await p.evaluate(() => [...document.querySelectorAll('[data-testid=order-cart] button, [data-testid=order-cart] a')].filter((e) => e.getBoundingClientRect().height < 44).length);
      pass(/Retour à la liste/.test(t) && /À prendre chez GAPOB/.test(t) && /Pas ici/.test(t) && /C'est commandé/.test(t) && /Commander/.test(t) && !/\b(Order|Not here|Not found|Get it|boxes|Back)\b/.test(t) && wide <= 0 && small === 0 && !p._errors.length, `${name}: in French, nothing sticks out (${Math.round(wide)}), every button is big enough (${small})`);
      await p.screenshot({ path: `ordercarts-${name}.png` }); await ctx.close(); }),
  ].map((run) => run().catch((e) => pass(false, e.message.slice(0, 500)))));
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nAll good');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message.slice(0, 900)); process.exit(1); });
