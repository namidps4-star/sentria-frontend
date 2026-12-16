// Food plant dashboard: the four tiles count what their labels say, and the
// hygiene card shows a failed hygiene check instead of "all clear".
const { chromium } = require('playwright');
const path = require('path');
const { LAUNCH, APP_URL } = require('./env');
const SHOTS = path.join(__dirname, 'shots');
const now = new Date().toISOString().replace('Z', '+00:00');
const A = (id, eq, key, sev = 'CRITICAL') => ({ id, equipment: eq, sector: 'industry', business_type: 'usine-agroalimentaire', severity: sev, date: now, alert_key: key, message: `MSG ${eq}`, risk_score: 70 });
const ALERTS = [
  A(1, 'Drying oven 1', 'industry.food_temp.critical'),
  A(2, 'Shelling line 2', 'industry.production.critical'),
  A(3, 'Peeling line', 'industry.hygiene.failed'),
];
const LS = { sentria_onboarded: '1', sentria_sector: 'industry', sentria_sectors: '["industry"]', sentria_business_type: 'usine-agroalimentaire', sentria_equipment: '["temperature","hygiene-lead-time","production"]' };
let failed = 0;
const pass = (ok, l) => { if (!ok) failed++; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };
let browser;
async function open({ lang = 'en', theme = 'light', vw = 1440 } = {}) {
  const p = await browser.newPage({ viewport: { width: vw, height: 1400 } });
  p._errors = []; p.on('pageerror', e => p._errors.push(e.message));
  await p.route(/\/alerts(\?|$)/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ALERTS) }));
  await p.route(/\/recommendations/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ recommendations: ALERTS.map(a => ({ ...a, recommended_action: `ACT ${a.equipment}`, action_category: 'stock', confidence: 0.8 })) }) }));
  await p.route(/\/(assignments|contractors)/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"assignments":[],"contractors":[]}' }));
  await p.addInitScript(ls => { localStorage.clear(); for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v); }, { ...LS, sentria_language: lang, sentria_theme: theme });
  await require('./auth-mock').signedIn(p); await p.goto(APP_URL, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  return p;
}
// The tile's label followed by its number, as innerText lays them out.
const tile = (t, label) => { const m = t.match(new RegExp(label + '[\\s\\S]{0,40}?\\n\\s*(\\d+)')); return m ? m[1] : null; };
(async () => {
  browser = await chromium.launch(LAUNCH);

  console.log('== English tiles and hygiene card');
  { const p = await open();
    const t = await p.evaluate(() => document.body.innerText);
    pass(tile(t, 'Hygiene stops and risks') === '1', 'hygiene tile counts the failed check (1)');
    pass(tile(t, 'Temperature deviations') === '1', 'temperature tile counts the food temperature alert (1)');
    pass(tile(t, 'Lines with alerts') === '3', 'lines tile reads 3');
    pass(!/Imminent hygiene shutdowns|Lines monitored/.test(t), 'old positional labels gone');
    const card = p.getByRole('button', { name: /See a hygiene shutdown coming/ }).first();
    const cardText = await card.innerText().catch(() => '');
    const temp = await p.getByRole('button', { name: /^Temperature/ }).first().innerText().catch(() => '');
    pass(/^\s*1\b/.test(temp) || /\b1\b/.test(temp), `temperature card counts the food temperature alert (${temp.replace(/\s+/g, ' ').slice(0, 40)})`);
    pass(/^\s*1\b/.test(cardText), `hygiene card counts 1 (${cardText.replace(/\s+/g, ' ').slice(0, 60)})`);
    await p.screenshot({ path: path.join(SHOTS, 'foodplant-tiles.png'), fullPage: false });
    await card.click(); await p.waitForTimeout(800);
    const view = await p.evaluate(() => document.body.innerText);
    pass(/Peeling line/.test(view), 'hygiene view lists the failed line');
    pass(/1 critical/.test(view) && !/all clear/.test(view), 'hygiene card reads 1 critical, not all clear');
    pass(p._errors.length === 0, 'no page errors');
    await p.screenshot({ path: path.join(SHOTS, 'foodplant-light.png'), fullPage: false });
    await p.close(); }

  console.log('== French, dark');
  { const p = await open({ lang: 'fr', theme: 'dark' });
    const t = await p.evaluate(() => document.body.innerText);
    pass(tile(t, 'Arrêts et risques sanitaires') === '1', 'FR hygiene tile reads 1');
    pass(tile(t, 'Écarts de température') === '1', 'FR temperature tile reads 1');
    pass(tile(t, 'Lignes en alerte') === '3', 'FR lines tile reads 3');
    pass(!/rien à signaler/.test(await p.getByRole('button', { name: /Anticiper un arrêt sanitaire/ }).first().innerText().catch(() => 'rien à signaler')), 'FR hygiene card not all clear');
    await p.screenshot({ path: path.join(SHOTS, 'foodplant-dark.png'), fullPage: false });
    await p.close(); }

  console.log('== Phone');
  { const p = await open({ vw: 390 });
    pass(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scroll at 390 px');
    await p.screenshot({ path: path.join(SHOTS, 'foodplant-390.png'), fullPage: false });
    await p.close(); }

  await browser.close();
  console.log(failed ? `${failed} FAILED` : 'ALL PASS');
  process.exit(failed ? 1 : 0);
})();
