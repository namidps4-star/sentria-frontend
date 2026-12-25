// PH-FIX: from an alert that says the stock figure is wrong, one button opens the product in the pharmacy's own software.
// Every call to Meditect is caught here: nothing reaches it, and no signed-in Meditect was tried.
const { chromium } = require('playwright');
const { LAUNCH, APP_URL } = require('./env');
const { signedIn } = require('./auth-mock');
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };
const NAME = 'Crème & Co 5 %';
const now = new Date().toISOString();

(async () => {
  const seen = [];
  const b = await chromium.launch(LAUNCH);
  const open = async ({ key = 'health.stock.count_gap', params = [['stock', 6], ['counted', 4], ['gap', 2]], software = null, lang = 'en', theme = 'light', vw = 1440, clipboard = true } = {}) => {
    const ctx = await b.newContext({ viewport: { width: vw, height: vw < 500 ? 844 : 1000 }, locale: lang === 'fr' ? 'fr-FR' : 'en-US', deviceScaleFactor: process.env.E2E_SCALE ? Number(process.env.E2E_SCALE) : 1, permissions: clipboard ? ['clipboard-read', 'clipboard-write'] : [] });
    await ctx.route(/meditect\.com/, async (q) => { seen.push({ url: new URL(q.request().url()), referer: (await q.request().allHeaders()).referer }); await q.fulfill({ status: 200, contentType: 'text/html', body: '<title>Meditect</title>ok' }); });
    const p = await ctx.newPage(); p._errors = []; p.on('pageerror', (e) => p._errors.push(e.message));
    const row = { equipment: NAME, sector: 'health', business_type: 'pharmacie', severity: 'CRITICAL', date: now, alert_key: key, message: lang === 'fr' ? 'Le logiciel dit 6, vous avez compté 4.' : 'The software says 6, you counted 4.' };
    const send = (r, body) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    await p.route(/\/alerts(\?|$)/, (r) => send(r, [{ ...row, id: 'a', risk_score: 70, params }]));
    await p.route(/\/recommendations/, (r) => send(r, { recommendations: [{ ...row, recommended_action: lang === 'fr' ? 'Corrigez le chiffre dans votre logiciel.' : 'Correct the figure in your software.', action_category: 'stock', confidence: 0.8 }] }));
    await p.route(/\/(contractors|assignments)/, (r) => send(r, { contractors: [], assignments: [] }));
    const store = { sentria_onboarded: '1', sentria_sector: 'health', sentria_sectors: '["health"]', sentria_business_type: 'pharmacie', sentria_language: lang, sentria_company_name: 'Acme', sentria_theme: theme, ...(software && { sentria_software: software }) };
    await p.addInitScript(([s, broken]) => { if (broken) Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } }); if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.clear(); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); } }, [store, !clipboard]);
    await signedIn(p); await p.goto(APP_URL, { waitUntil: 'networkidle' });
    await p.locator('tbody tr').first().click(); await p.locator('[data-alert-detail]').waitFor();
    return p;
  };
  const id = (p, name) => p.locator('[data-alert-detail]').getByTestId(name);
  const kept = (p) => p.evaluate(() => localStorage.getItem('sentria_software'));
  const clip = (p) => p.evaluate(() => navigator.clipboard.readText());
  const newTab = async (p, act) => { const [t] = await Promise.all([p.context().waitForEvent('page'), act()]); await t.waitForLoadState(); return t; };

  const onProduct = () => { const u = seen.at(-1).url; return u.origin + u.pathname === 'https://pharmacie.meditect.com/stocks/produits/liste' && u.searchParams.get('query') === NAME; };

  console.log('== the first time');
  let p = await open();
  pass(await p.locator('[data-alert-action] [data-testid=software-ask]').count() === 1, 'the button sits in "Do this now", in the black box');
  await id(p, 'software-ask').click();
  pass(await p.locator('[data-alert-detail] input').count() === 0 && /Which software/.test(await id(p, 'software-fix').innerText()), 'it asks which software, and there is nothing to type or paste');
  let t = await newTab(p, () => id(p, 'software-open').click());
  pass(seen.length === 1 && onProduct() && await kept(p) === 'meditect', 'one tap on Meditect opens it on the product: ' + seen[0].url.search);
  await t.close(); await p.bringToFront(); await p.evaluate(() => navigator.clipboard.writeText('old'));

  console.log('== every other time');
  pass(/Open the product again/.test(await id(p, 'software-open').innerText()), 'after a click the button says it can be clicked again');
  t = await newTab(p, () => id(p, 'software-open').click());
  pass(seen.length === 2 && onProduct() && !seen[1].referer, 'one click, on the product; Meditect is not told where the click came from');
  await t.evaluate(() => { sessionStorage.signedIn = 'yes'; }); await p.bringToFront(); await id(p, 'software-open').click(); await p.waitForTimeout(500);
  pass(seen.length === 3 && onProduct() && p.context().pages().length === 2 && await t.evaluate(() => sessionStorage.signedIn) === 'yes', 'the next click uses the same tab, and a sign-in kept in that tab only is still there');
  await p.reload(); await p.locator('tbody tr').first().click(); pass(/Correct it in Meditect/.test(await id(p, 'software-open').innerText()), 'on another day the button names Meditect');
  await id(p, 'software-open').click(); await p.waitForTimeout(500);
  pass(seen.length === 4 && p.context().pages().length === 2, 'the same tab again after SentrIA was reloaded');
  await p.bringToFront();
  pass(await clip(p) === NAME && /^Type 4\. The product does not show\? Paste its name/.test(await id(p, 'software-said').innerText()), 'the figure to type is said, and the name is copied in case a sign-in loses the page');

  pass(/ask you to sign in\? Sign in and leave that tab open\. Then come back here/.test(await id(p, 'software-stay').innerText()), 'and how to stay signed in');

  console.log('== another software');
  await p.evaluate(() => navigator.clipboard.writeText('old')); await id(p, 'software-change').click();
  const pages = p.context().pages().length; await id(p, 'software-other').click(); await p.waitForTimeout(300);
  pass(await kept(p) === 'other' && await clip(p) === NAME && /Name copied\. Paste it in your software's search\. Type 4\./.test(await id(p, 'software-said').innerText()), 'the name is copied, and it says what to do');
  await id(p, 'software-copy').click(); await p.waitForTimeout(300);
  pass(p.context().pages().length === pages && seen.length === 4 && !/Meditect|sign in/.test(await id(p, 'software-fix').innerText()) && !p._errors.length, 'Meditect is never opened nor named ' + p._errors.join('|'));
  await p.context().close();

  console.log('== the other cases');
  p = await open({ key: 'health.stock.negative', params: [['stock', -2], ['below', 2]], software: 'meditect' }); await newTab(p, () => id(p, 'software-open').click()); await p.bringToFront();
  pass(/Count the boxes, then type the right number/.test(await id(p, 'software-said').innerText()), 'below zero: count first, no figure is made up'); await p.context().close();
  p = await open({ software: 'meditect', clipboard: false }); await newTab(p, () => id(p, 'software-open').click()); await p.bringToFront();
  pass(/Type its name in the search/.test(await id(p, 'software-said').innerText()), 'a copy that fails is not called copied'); await p.context().close();
  p = await open({ software: 'javascript:alert(1)' });
  pass(await p.locator('[data-testid=software-open]').count() === 0 && await id(p, 'software-ask').count() === 1, 'an unknown word in the store is no link: it asks again'); await p.context().close();
  p = await open({ key: 'health.stock.critical_low', params: [['stock', 5]] });
  pass(await id(p, 'software-fix').count() === 0, 'an alert about ordering has no such button'); await p.context().close();

  console.log('== the full recommendation, and Tracking');
  for (const [name, set] of [['', {}], ['-390-dark', { vw: 390, theme: 'dark' }]]) {
    p = await open({ software: 'meditect', ...set });
    await p.locator('[data-alert-detail]').getByRole('button', { name: 'See the recommendation' }).click();
    const popup = p.locator('[data-popup-action]'); t = await newTab(p, () => popup.getByTestId('software-open').click()); await t.close(); await p.bringToFront();
    pass(onProduct() && /^Type 4\./.test(await popup.getByTestId('software-said').innerText()), `the full recommendation${name}: opens the product, says 4`);
    await p.waitForTimeout(400); await p.screenshot({ path: `softwarefix-popup${name}.png` }); await p.keyboard.press('Escape');
    await p.evaluate(() => document.querySelector('[data-nav="tracking"]').click());
    await p.getByRole('button', { name: `Priority detail for ${NAME}` }).locator('visible=true').first().click(); await p.locator('#priority-detail-title').waitFor();
    const card = p.locator('[aria-labelledby=priority-detail-title]'); t = await newTab(p, () => card.getByTestId('software-open').click()); await t.close(); await p.bringToFront();
    pass(onProduct() && /^Correct the number\./.test(await card.getByTestId('software-said').innerText()), `Tracking${name}: opens the product, and makes up no figure`);
    await p.waitForTimeout(400); await p.screenshot({ path: `softwarefix-tracking${name}.png` });
    pass(await card.evaluate((el) => el.scrollWidth <= el.clientWidth) && !p._errors.length, 'nothing sticks out'); await p.context().close();
  }

  console.log('== French, dark, a phone');
  for (const [name, set] of [['fr', { lang: 'fr' }], ['dark', { lang: 'fr', theme: 'dark' }], ['390', { lang: 'fr', vw: 390 }], ['390-dark', { lang: 'fr', vw: 390, theme: 'dark' }]]) {
    p = await open(set); const box = p.locator('[data-alert-detail]');
    await box.screenshot({ path: `softwarefix-${name}.png` });
    await id(p, 'software-ask').click(); await box.screenshot({ path: `softwarefix-${name}-ask.png` });
    const words = await id(p, 'software-fix').innerText();
    t = await newTab(p, () => id(p, 'software-open').click()); await t.close(); await p.bringToFront(); await p.waitForTimeout(300);
    await box.screenshot({ path: `softwarefix-${name}-said.png` }); const said = await id(p, 'software-fix').innerText();
    const out = await box.evaluate((el) => el.scrollWidth - el.clientWidth);
    pass(out <= 0 && !p._errors.length && /Quel est votre logiciel/.test(words) && /Rouvrir le produit/.test(said) && /Tapez 4\. Le produit ne s'affiche pas/.test(said), `${name}: in French, nothing sticks out`);
    await p.context().close();
  }
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nAll passed.');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message.slice(0, 900)); process.exit(1); });
