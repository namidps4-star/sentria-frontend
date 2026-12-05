// Logistics: the Resources tab is gone, and demurrage is priced per container per day, with no invented tariff.
const { chromium } = require('playwright');
const { LAUNCH, APP_URL } = require('./env');
const { signedIn } = require('./auth-mock');

let fails = 0;
const pass = (ok, label) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${label}`); };

const MIN = 60e3;
const now = Date.now();
const row = (id, equipment, severity, alertKey, msAgo, message, risk) => ({
  id, equipment, sector: 'logistics', business_type: 'port-conteneurs', severity, alert_key: alertKey,
  risk_score: risk, message, date: new Date(now - msAgo).toISOString(),
});
const ROWS = [
  row('p1', 'MSKU 482915-3', 'CRITICAL', 'port.customs.free_time_risk', 5 * MIN, '28h of demurrage exposed : release projected in 40h against 12h of free time left', 85),
  row('p2', 'TGHU 770142-8', 'CRITICAL', 'port.customs.inspection_hold', 9 * MIN, '20h of free time left with a customs inspection open', 80),
];
const LS = {
  sentria_language: 'en', sentria_onboarded: 'true', sentria_company_name: 'Cotonou Transit',
  sentria_sector: 'logistics', sentria_sectors: '["logistics"]', sentria_country: 'BJ',
  sentria_business_type: 'port-conteneurs', sentria_ops_types: '["port"]', sentria_ops_type: 'port',
  sentria_equipment: '["blockages","wait","cost","anticipate","recommend","resources"]',
};

(async () => {
  const b = await chromium.launch(LAUNCH);
  const open = async ({ vw = 1440, theme = 'light', extra = {} } = {}) => {
    const p = await b.newPage({ viewport: { width: vw, height: 900 }, locale: 'en-US' });
    p._errs = [];
    p.on('pageerror', e => p._errs.push(e.message));
    await p.route(/onrender\.com\//, r => {
      const u = new URL(r.request().url());
      const body = u.pathname === '/alerts' ? ROWS : { recommendations: [], assignments: [], contractors: [] };
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    });
    await p.addInitScript(ls => { if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.clear(); Object.entries(ls).forEach(([k, v]) => localStorage.setItem(k, v)); } }, { ...LS, sentria_theme: theme, ...extra });
    await signedIn(p, 'u', 'a@b.c', { plan: 'business' });
    await p.goto(APP_URL);
    await p.waitForTimeout(2000);
    return p;
  };
  const tab = (p, name) => p.getByRole('button', { name: new RegExp('^' + name) }).first();
  const text = p => p.locator('body').innerText();

  console.log('== the Resources tab is gone, even for an account that saved it');
  let p = await open();
  pass(await p.getByRole('button', { name: /^Resources/ }).count() === 0, 'no Resources tab');
  await tab(p, 'Cost').click();
  await p.waitForTimeout(1500);
  let t = await text(p);
  pass(/Demurrage is not priced yet/.test(t), 'no tariff set: the view says demurrage is not priced');
  pass(/set rate/.test(t), 'the demurrage line shows "set rate", not a made-up amount');
  await p.screenshot({ path: 'logcost-unpriced.png', fullPage: true });

  console.log('== price it: 28 h over free time is 2 started days');
  await p.getByRole('button', { name: /Set my rate/ }).first().click();
  const input = p.locator('label', { hasText: 'Demurrage' }).locator('input');
  await input.fill('25000');
  await p.waitForTimeout(500);
  t = await text(p);
  pass(/2 d × 25000/.test(t), 'the line reads 2 d × 25000');
  pass(/50[\s  ,.]?000/.test(t), 'the exposure is 50,000');
  pass(!/Demurrage is not priced yet/.test(t), 'the prompt goes away once priced');
  pass(/F ?CFA/i.test(t), 'the symbol is the company\'s own currency (F CFA)');
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('sentria_cost_rates') || '{}'));
  pass(saved.demurrage === 25000 && saved._v === 2, 'the rate is stored with version 2');
  pass(p._errs.length === 0, 'no page errors ' + p._errs.join('|'));
  await p.screenshot({ path: 'logcost-priced.png', fullPage: true });
  await p.close();

  console.log('== an old hourly rate is not read as a daily one');
  p = await open({ extra: { sentria_cost_rates: '{"wait":45,"temperature":120,"service":15,"demurrage":6}' } });
  await tab(p, 'Cost').click();
  await p.waitForTimeout(1500);
  t = await text(p);
  pass(/Demurrage is not priced yet/.test(t), 'the stored 6 per hour is dropped, so the prompt shows');
  await p.close();

  console.log('== dark, and 390 px');
  p = await open({ theme: 'dark' });
  await tab(p, 'Cost').click();
  await p.waitForTimeout(1200);
  await p.screenshot({ path: 'logcost-dark.png' });
  await p.close();
  p = await open({ vw: 390 });
  await tab(p, 'Cost').click();
  await p.waitForTimeout(1200);
  pass(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scroll at 390 px');
  await p.screenshot({ path: 'logcost-390.png' });
  await p.close();

  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
