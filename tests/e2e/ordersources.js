// F-SOURCE: the order list, cut by wholesaler. What one does not have moves to the next, what was found is remembered and tagged.
// What comes after "Order" is in ordercarts.js.
const { chromium } = require('playwright');
const { LAUNCH } = require('./env');
const { tab } = require('./open-page');
const { line, src, opener } = require('./order-setup');
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };

(async () => {
  const b = await chromium.launch(LAUNCH);
  const open = opener(b);
  const steps = async (p) => (await p.getByTestId('order-place').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()).join(' | ');
  const rows = (p) => p.getByTestId('order-line').evaluateAll((e) => e.map((x) => x.querySelector('button').innerText.split('\n')[0]).join());
  const row = (p, name) => p.getByTestId('order-line').filter({ hasText: name });
  const go = async (p, n) => { await p.getByTestId('order-place').nth(n).click(); await p.waitForTimeout(150); };
  const miss = async (p, name) => { await row(p, name).getByTestId('order-missing').click(); await p.waitForTimeout(300); };
  const basket = (p) => p.getByTestId('order-basket').innerText();

  console.log('== one wholesaler at a time');
  { const { p, ctx } = await open();
    pass(await steps(p) === 'UbiPharm 2 | GAPOB 1 | PromoPharma 0' && await rows(p) === 'Amoxicillin 250 mg,Paracetamol 500 mg', `the first one gets what is not known elsewhere: ${await steps(p)}`);
    pass(/Your whole order/.test(await basket(p)) && /39 boxes/.test(await basket(p)) && /3 medicines, 2 wholesalers/.test(await basket(p)) && await p.getByTestId('order-split').innerText() === 'Order', 'the black box counts the whole order, with one button');
    pass(await p.getByTestId('order-tag').count() === 0, 'nothing is claimed about a product never ordered');
    await go(p, 1);
    pass(await rows(p) === 'Zinc 20 mg' && /Get it from GAPOB/.test(await p.getByTestId('order-tag').innerText()) && /Not found at UbiPharm/.test(await p.getByTestId('order-notat').innerText()), 'zinc was only at GAPOB: it is there at once, with the tag');
    await p.screenshot({ path: 'ordersources-tag.png' }); await go(p, 0);
    pass(await row(p, 'Amoxicillin').getByTestId('order-missing').innerText() === 'Not at UbiPharm?', 'the button names the wholesaler it is about');

    console.log('== not found: the next one');
    await miss(p, 'Amoxicillin');
    pass(JSON.stringify(p._facts[0]) === '[{"product":"Amoxicillin 250 mg","wholesaler":"UbiPharm","has":false}]' && await steps(p) === 'UbiPharm 1 | GAPOB 2 | PromoPharma 0', 'one tap moves it to GAPOB, and SentrIA is told');
    pass(/Amoxicillin 250 mg: order it from GAPOB/.test(await p.getByTestId('order-moved').innerText()) && /39 boxes/.test(await basket(p)), 'it says where, and no box is lost');
    await p.screenshot({ path: 'ordersources-moved.png' });
    await p.getByTestId('order-moved').getByRole('button').click(); await p.waitForTimeout(300);
    pass(p._facts[1][0].has === null && await steps(p) === 'UbiPharm 2 | GAPOB 1 | PromoPharma 0' && await rows(p) === 'Amoxicillin 250 mg,Paracetamol 500 mg', 'Undo puts it back');
    await miss(p, 'Amoxicillin');

    await go(p, 0);
    console.log('== nobody has it');
    await miss(p, 'Paracetamol'); await go(p, 1); await miss(p, 'Paracetamol'); await go(p, 2); await miss(p, 'Paracetamol');
    pass(/none of your wholesalers had it/.test(await p.getByTestId('order-moved').innerText()) && / Not found 1$/.test(await steps(p)), 'after the last one it is under Not found');
    await go(p, 3);
    pass(await rows(p) === 'Paracetamol 500 mg' && /27 boxes/.test(await basket(p)) && /Not found at UbiPharm, GAPOB, PromoPharma/.test(await p.getByTestId('order-notat').innerText()), 'it says who was asked, and it is out of the order');
    await p.screenshot({ path: 'ordersources-nowhere.png' });
    await row(p, 'Paracetamol').getByTestId('order-missing').click(); await p.waitForTimeout(300);
    pass(p._facts.at(-1).length === 3 && p._facts.at(-1).every((f) => f.has === null) && (await steps(p)).startsWith('UbiPharm 1'), 'Look again starts from the first');

    console.log('== a save that fails');
    p._status = 503; const before = await steps(p); await go(p, 0); await miss(p, 'Paracetamol');
    pass(/not saved/.test(await p.getByRole('alert').first().innerText()) && await steps(p) === before, 'it says so, and nothing moves');
    pass(p._errors.length === 0, 'no page errors ' + p._errors.join('|')); await ctx.close(); }
  { const { p, ctx } = await open({ order: [line('Zinc 20 mg', 1, 14, [src('gapob', true)])] });
    await miss(p, 'Zinc'); await p.getByTestId('order-moved').getByRole('button').click(); await p.waitForTimeout(300);
    pass(p._facts[1][0].has === true && await p.getByTestId('order-tag').count() === 1, 'Undo on a known place keeps what was known'); await ctx.close(); }

  console.log('== as before, when there is nothing to choose');
  for (const [name, set] of [['one wholesaler', { names: ['UbiPharm'] }], ['before migration 041', { can_source: false }]]) {
    const { p, ctx } = await open(set);
    pass(await p.getByTestId('order-places').count() === 0 && await p.getByTestId('order-missing').count() === 0 && await p.getByTestId('order-line').count() === 3 && /39 boxes/.test(await basket(p)), `${name}: one list, one order`);
    await p.getByTestId('order-done').click(); await p.waitForTimeout(300);
    pass(!('wholesaler' in p._marks[0]), 'and no wholesaler is sent'); await ctx.close(); }

  console.log('== the order of the wholesalers');
  { const { p, ctx } = await open();
    await tab(p, 'Wholesalers').click(); await p.waitForTimeout(500);
    pass(/starts with the first/.test(await p.getByTestId('wholesaler-order').innerText()) && await p.getByTestId('wholesaler-up').count() === 2, 'the page says the first is tried first');
    await p.getByRole('button', { name: 'Try GAPOB earlier' }).click(); await p.waitForTimeout(200);
    pass(await p.getByTestId('wholesaler-name').evaluateAll((e) => e.map((x) => x.value).join()) === 'GAPOB,UbiPharm,PromoPharma', 'the arrow moves one up');
    await p.screenshot({ path: 'ordersources-wholesalers.png' });
    await tab(p, 'What to order').click(); await p.waitForTimeout(600);
    pass(await steps(p) === 'GAPOB 3 | UbiPharm 0 | PromoPharma 0', 'and the order starts there'); await ctx.close(); }

  console.log('== French, dark, a phone');
  for (const [name, set] of [['fr', { lang: 'fr' }], ['fr-dark', { lang: 'fr', theme: 'dark' }], ['390', { lang: 'fr', vw: 390 }], ['390-dark', { lang: 'fr', vw: 390, theme: 'dark' }]]) {
    const { p, ctx } = await open(set); await miss(p, 'Amoxicillin'); await p.screenshot({ path: `ordersources-${name}-moved.png` }); await go(p, 1);
    const t = await p.locator('main').innerText(); const wide = await p.evaluate(() => { const m = document.querySelector('main'); return m.scrollWidth - m.clientWidth; });
    pass(/Commandez chez/.test(t) && /À prendre chez GAPOB/.test(t) && /Pas trouvé chez UbiPharm/.test(t) && /Toute votre commande/.test(t) && !/\b(Order|Not found|Not at|Get it)\b/.test(t) && wide <= 0 && !p._errors.length, `${name}: in French, nothing sticks out (${wide})`);
    await p.screenshot({ path: `ordersources-${name}.png` }); await ctx.close(); }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nAll good');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message.slice(0, 900)); process.exit(1); });
