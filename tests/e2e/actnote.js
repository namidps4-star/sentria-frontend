// The note under the department name: it must not say "no alert imported" when alerts were imported.
const { chromium } = require('playwright');
const { LAUNCH, APP_URL } = require('./env');
const { signedIn } = require('./auth-mock');

let fails = 0;
const pass = (ok, label) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${label}`); };

// Alerts saved without an activity: no business_type, and a key that names no activity.
const ROWS = [
  { id: 'a1', equipment: 'Amoxicillin 500', sector: 'health', severity: 'WARNING', alert_key: 'health.stock.low', risk_score: 60, message: 'Low stock', date: new Date(Date.now() - 6e4).toISOString() },
];
const LS = {
  sentria_language: 'en', sentria_onboarded: 'true', sentria_company_name: 'Pharmacie Test',
  sentria_sector: 'health', sentria_sectors: '["health"]', sentria_country: 'BJ',
  sentria_business_type: 'pharmacie', sentria_theme: 'light',
};

(async () => {
  const b = await chromium.launch(LAUNCH);
  const open = async (rows) => {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 }, locale: 'en-US' });
    p._errs = [];
    p.on('pageerror', e => p._errs.push(e.message));
    await p.route(/onrender\.com\//, r => {
      const u = new URL(r.request().url());
      const body = u.pathname === '/alerts' ? rows : { recommendations: [], assignments: [], contractors: [] };
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    });
    await p.addInitScript(ls => { if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.clear(); Object.entries(ls).forEach(([k, v]) => localStorage.setItem(k, v)); } }, LS);
    await signedIn(p, 'u', 'a@b.c', { plan: 'business' });
    await p.goto(APP_URL);
    await p.waitForTimeout(2000);
    return p;
  };

  console.log('== alerts imported, none names an activity');
  let p = await open(ROWS);
  let t = await p.locator('body').innerText();
  pass(/Configured activity/.test(t), 'the configured activity is named');
  pass(!/No imported alert/i.test(t), 'no "No imported alert" wording');
  pass(/Your alerts do not name an activity yet, so all of them are shown/.test(t), 'the note says alerts carry no activity yet');
  pass(p._errs.length === 0, 'no page errors ' + p._errs.join('|'));
  await p.screenshot({ path: 'actnote-alerts.png' });
  await p.close();

  console.log('== nothing imported yet');
  p = await open([]);
  t = await p.locator('body').innerText();
  pass(!/all of them are shown/.test(t), 'no "all of them are shown" with no alerts');
  pass(!/No imported alert/i.test(t), 'no "No imported alert" wording');
  await p.close();

  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
