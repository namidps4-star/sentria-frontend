// The dashboard's blocks, all present and in order, on the pharmacy screen: the redesign changed the Top 5, the two
// charts, the stock list and the alerts, and left the banner, the five products to count, the pills, the priority widget,
// the four figures and the department tabs alone. Also: a tap on an alert brings its detail on screen on a phone, and other sectors keep icons.
const { chromium } = require('playwright');
const { LAUNCH, APP_URL } = require('./env');
const { signedIn } = require('./auth-mock');
let fails = 0; const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };

const at = h => new Date(Date.now() - h * 36e5).toISOString();
const A = [
  ['Paracetamol 1 g', 'health.expiry.expired_value', 'CRITICAL', [['value', 12400], ['currency', 'CFA'], ['stock', 3], ['days', -25]], 'expiry', 90, 88],
  ['Amoxicillin 250 mg', 'health.stock.critical_low', 'CRITICAL', [['stock', 2], ['min_stock', 10]], 'stock', 78, 84],
  ['Vitamin C 500 mg', 'health.stock.count_gap', 'CRITICAL', [['stock', 6], ['counted', 4], ['gap', 2]], 'stock', 66, 80],
  ['Eye drops 10 ml', 'health.expiry.warning_value', 'WARNING', [['value', 8200], ['currency', 'CFA'], ['days', 24], ['stock', 4]], 'expiry', 54, 72],
  ['Cough syrup 125 ml', 'health.stock.low', 'WARNING', [['stock', 9], ['min_stock', 10]], 'stock', 41, 66],
];
const alerts = A.map(([equipment, alert_key, severity, params], i) => ({ id: 'a' + i, equipment, alert_key, severity, params, message: 'MSG ' + equipment, sector: 'health', business_type: 'pharmacie', date: at(i + 1) }));
const recommendations = A.map(([equipment, alert_key, severity, , action_category, risk_score, confidence], i) => ({ id: 'r' + i, equipment, alert_key, severity, action_category, risk_score, confidence, message: 'MSG', reasoning: 'WHY', recommended_action: 'ACT ' + equipment, sector: 'health', business_type: 'pharmacie', date: at(i + 1) }));
const COUNT = ['Zinc 20 mg', 'Doliprane 1 g', 'Xalatan', 'Aspirin 100 mg', 'Folic acid 5 mg'];

(async () => {
  const b = await chromium.launch(LAUNCH);
  const open = async ({ lang = 'en', theme = 'light', vw = 1440, plan = 'pro', sector = 'health', data = alerts, recs = recommendations } = {}) => {
    const ctx = await b.newContext({ viewport: { width: vw, height: 900 }, locale: lang === 'fr' ? 'fr-FR' : 'en-US' });
    const p = await ctx.newPage(); p._errors = []; p.on('pageerror', e => p._errors.push(e.message));
    await p.route(/onrender\.com\//, r => {
      const path = new URL(r.request().url()).pathname;
      const body = path === '/alerts' ? data : path === '/stock-counts' ? { persisted: true, list_date: '2026-12-22', items: COUNT.map(product => ({ product, result: null })), to_fix: [], why: [] } : { recommendations: recs, assignments: [], contractors: [] };
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    });
    await p.addInitScript(v => { for (const [k, x] of Object.entries(v)) localStorage.setItem(k, x); }, { sentria_onboarded: 'true', sentria_company_name: 'Acme', sentria_sector: sector, sentria_sectors: JSON.stringify([sector]), ...(sector === 'health' ? { sentria_business_type: 'pharmacie', sentria_equipment: '["stocks","cold-chain","expiry","medications"]' } : {}), sentria_language: lang, sentria_theme: theme, sentria_guide_done: '1', sentria_software: 'meditect' });
    await signedIn(p, 'u-1', 'ama@acme.test', { plan }); await p.goto(APP_URL); await p.locator('#alerts-table tbody tr').first().waitFor(); await p.waitForTimeout(1500);
    return { p, ctx };
  };
  const fits = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

  const order = async () => {
    console.log('== every block, in order');
    const { p, ctx } = await open();
    const tops = await p.evaluate(() => {
      const byText = (sel, t) => [...document.querySelectorAll(sel)].find(e => e.textContent.trim().startsWith(t));
      const blocks = { banner: byText('main h1, main h2', 'What needs your attention'), top5: document.querySelector('[data-testid=top5]'), count: document.querySelector('[data-testid=stock-count]'), pills: byText('main button', 'All5'), widget: document.querySelector('[data-testid=priority-track]'), context: byText('main p, main h3, main span, main div', 'General context'), figures: byText('main span, main p', 'Critical stockouts'), trend: document.querySelector('[data-tour=trend]'), stock: document.querySelector('[data-card=stock]'), alerts: document.querySelector('#alerts-table'), tabs: byText('main button, main a, main span', 'Clinic / Hospital') };
      const all = Object.entries(blocks); // the tabs stick to the window's edge, so the page's own order is what counts
      return all.map(([k, e], i) => [k, !!e, i === 0 || !!(e && all[i - 1][1] && all[i - 1][1].compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING)]);
    });
    pass(tops.every(t => t[1]), 'all eleven are there: ' + tops.map(t => t[0]).join(', '));
    pass(tops.every(t => t[2]), 'from top to bottom in that order');
    const widget = p.getByTestId('priority-track');
    pass(await widget.locator('button').count() === 4, 'the widget holds the four saved priorities');
    await widget.getByRole('button', { name: /Expiry/ }).click(); await p.waitForTimeout(500);
    pass(await p.locator('#alerts-table tbody tr').count() === 2, 'a tap on Expiry leaves its two alerts in the table');
    await p.getByRole('button', { name: /Clear filters/ }).click(); await p.waitForTimeout(400);
    pass(await p.locator('#alerts-table tbody tr').count() === 5, 'Clear filters brings the five back');
    const count = p.getByTestId('stock-count');
    pass(await count.getByTestId('count-row').count() === 5 && (await Promise.all(COUNT.map(async n => (await count.innerText()).includes(n)))).every(Boolean), 'the five products to count today are all listed');
    pass(await p.locator('main .rounded-3xl', { hasText: /Critical stockouts|Low stock|Medicines affected|Cold chain alerts/ }).count() >= 4, 'the four figures keep their round tiles');

    console.log('== the new parts');
    const lead = p.getByTestId('top5-lead');
    pass(/You lose 12,400 CFA/.test((await lead.innerText()).replace(/\s/g, ' ')), 'the first priority says what it costs');
    pass(await p.locator('[data-testid=top5] [data-meter]').count() === 10, 'risk and confidence on all five');
    const round = await p.locator('[data-testid=top5] span.rounded-full', { hasText: /^(Critical|Warning)$/ }).count();
    pass(round === 5, `the severity tags are the round ones (${round})`);
    await p.locator('#alerts-table tbody tr', { hasText: 'Vitamin C' }).click();
    const card = p.locator('[data-alert-detail]'); await card.waitFor();
    pass(await card.locator('[data-alert-steps] > li').count() === 3 && /ACT Vitamin C/.test(await card.locator('[data-alert-action]').innerText()), 'three steps, the last one is what to do');
    const shape = await card.evaluate(el => ({ box: getComputedStyle(el.querySelector('[data-alert-action]')).borderRadius, button: getComputedStyle([...el.querySelectorAll('[data-alert-action] button, [data-alert-action] a')].find(e => /Meditect/.test(e.textContent))).borderRadius, step: getComputedStyle(el.querySelector('[data-alert-steps] li span span')).borderRadius }));
    pass(shape.box === '0px' && shape.button === '0px' && shape.step !== '0px', `the green box and its button are square, the 1-2-3 stay round (${Object.values(shape).join(', ')})`);
    pass(await p.evaluate(() => { const a = document.querySelector('[data-alert-detail]').getBoundingClientRect(), t = document.querySelector('#alerts-table table').getBoundingClientRect(); return a.left >= t.right; }), 'on a computer the detail stands beside the table');
    await card.getByRole('button', { name: 'Close the detail' }).click(); pass(await card.count() === 0, 'the X closes it');
    pass(p._errors.length === 0, 'no page errors ' + p._errors.join('|'));
    await ctx.close();
  };

  const phone = async () => {
    console.log('== a phone: French, dark');
    const { p, ctx } = await open({ lang: 'fr', theme: 'dark', vw: 390 });
    pass(await fits(p), 'no sideways scroll');
    await p.locator('#alerts-table tbody tr', { hasText: 'Vitamin C' }).click(); await p.waitForTimeout(1200);
    const y = await p.locator('[data-alert-detail]').evaluate(e => e.getBoundingClientRect().top);
    pass(y >= -5 && y < 300, `a tap on an alert brings its detail on screen (${Math.round(y)} px from the top)`);
    const t = await p.locator('main').innerText();
    pass(/Top 5 priorités/.test(t) && /Stock face au minimum/.test(t) && /Alertes/.test(t) && /Vous perdez/.test(t) && !/Do this now|Handled/.test(t), 'in French');
    pass(await fits(p) && p._errors.length === 0, 'still no sideways scroll, no page errors ' + p._errors.join('|'));
    await ctx.close();
  };

  const others = async () => {
    console.log('== another sector, and a plan without amounts');
    const one = [{ id: 'x', equipment: 'Reefer 3', alert_key: 'logistics.cold_chain.break', severity: 'CRITICAL', message: 'Too warm', sector: 'logistics', business_type: null, date: at(1), params: [] }];
    const l = await open({ sector: 'logistics', data: one, recs: [{ ...one[0], recommended_action: 'Check it', action_category: 'cold_chain', risk_score: null, confidence: 70 }] });
    pass(await l.p.locator('[data-testid=top5-lead] [data-alert-icon=cold]').count() === 1 && await l.p.locator('#alerts-table [data-alert-icon=cold]').count() === 1, 'a machine keeps its icon, never a medicine pack');
    pass(/—/.test(await l.p.locator('[data-meter=risk]').first().innerText()), 'no risk score: a dash, not a made-up number');
    pass(await l.p.getByTestId('stock-count').count() === 0, 'nothing to count outside a pharmacy');
    await l.ctx.close();
    const f = await open({ plan: 'starter' });
    pass(await f.p.locator('[data-money]').count() === 0, 'a plan without amounts does not see the money');
    await f.ctx.close();
  };

  await Promise.all([order(), phone(), others()]);
  await b.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
