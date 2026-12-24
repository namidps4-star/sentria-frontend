// A stock alert says nothing about delivery: SentrIA dropped the wholesalers' delivery times. An account that still has
// some saved sees its alerts as before, in the detail and in the popup, in both languages and on a phone.
const { chromium } = require('playwright');
const { LAUNCH, APP_URL } = require('./env');
const { signedIn } = require('./auth-mock');
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };

const ALL = [true, true, true, true, true, true, true];
const W = (id, name, before, after = before, cutoff = null) => ({ id, name, cutoff, before, after, days: ALL });
const now = new Date().toISOString();
const rec = (eq, key) => ({ equipment: eq, sector: 'health', business_type: 'pharmacie', severity: 'CRITICAL', date: now, message: `MSG ${eq}`, alert_key: key, recommended_action: `ACT ${eq}`, action_category: 'stock', confidence: 0.8 });
const alertOf = (eq, key, params) => ({ id: eq, equipment: eq, sector: 'health', business_type: 'pharmacie', severity: 'CRITICAL', date: now, alert_key: key, message: `MSG ${eq}`, risk_score: 70, params });

(async () => {
  const browser = await chromium.launch(LAUNCH);
  const open = async ({ key = 'health.stock.critical_low', params = [['stock', 50], ['stock_days_left', 2]], wholesalers = null, lang = 'en', theme = 'light', vw = 1440, popup = false } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: vw, height: vw < 500 ? 844 : 1000 }, locale: lang === 'fr' ? 'fr-FR' : 'en-US', timezoneId: 'UTC' });
    const p = await ctx.newPage(); p._errors = []; p.on('pageerror', e => p._errors.push(e.message));
    await p.route(/\/alerts(\?|$)/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([alertOf('Amoxicillin', key, params), alertOf('Paracetamol', key, params)]) }));
    await p.route(/\/recommendations/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ recommendations: [rec('Amoxicillin', key), rec('Paracetamol', key)] }) }));
    await p.route(/\/(contractors|assignments)/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"contractors":[],"assignments":[]}' }));
    const store = { sentria_onboarded: '1', sentria_sector: 'health', sentria_sectors: '["health"]', sentria_business_type: 'pharmacie', sentria_language: lang, sentria_company_name: 'Acme', sentria_theme: theme, sentria_timezone: 'gmt' };
    if (wholesalers) store.sentria_wholesalers = JSON.stringify(wholesalers);
    await p.addInitScript(s => { if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.clear(); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); } }, store);
    await signedIn(p); await p.goto(APP_URL, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    await p.locator('tbody tr').first().click(); await p.waitForTimeout(500);
    if (popup) { await p.getByRole('button', { name: lang === 'fr' ? /Voir la recommandation/ : /See the recommendation/ }).first().click(); await p.waitForTimeout(700); }
    return { p, ctx };
  };
  // Delivery times were dropped on the founder's word (2026-12-24): no alert talks about a wholesaler any more.
  const OLD = [W('a', 'Dakar Centre', 0), W('b', 'Thiès', 3)];
  for (const [name, o] of [['with an old list of delivery times', { wholesalers: OLD }], ['with no wholesaler', {}], ['the popup', { wholesalers: OLD, popup: true }], ['French, dark', { lang: 'fr', theme: 'dark', wholesalers: OLD }], ['a phone, the popup', { vw: 390, wholesalers: OLD, popup: true }]]) {
    const { p, ctx } = await open(o);
    const t = await p.locator('body').innerText();
    pass(/MSG Amoxicillin/.test(t) && (!o.popup || await p.locator('[aria-labelledby=recommendation-dialog-title]').count() === 1), `${name}: the alert itself is there`);
    pass(await p.locator('[data-testid^=alert-advice]').count() === 0 && !/Dakar Centre|Thiès|Add my wholesalers|Ajouter mes grossistes/.test(t), 'and it says nothing about delivery');
    pass(p._errors.length === 0, 'no page errors ' + p._errors.join('|'));
    await ctx.close();
  }

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 1 : 0);
})();
