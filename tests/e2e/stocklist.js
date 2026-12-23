// F-CONNECT: "Get new list", first on the pharmacy dashboard. How old the list is, the request, the wait, why it failed,
// a computer that does not answer, no second try after a refused password; absent with no Connector and elsewhere.
const { chromium } = require('playwright');
const path = require('path');
const { LAUNCH, APP_URL } = require('./env');
const { signedIn } = require('./auth-mock');
const SHOTS = process.env.E2E_SHOTS || path.join(__dirname, 'shots');
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };
const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const ago = m => new Date(Date.now() - m * 60000).toISOString();
const PC = (over = {}) => ({ id: 'c1', site_id: 's1', kind: 'connector', label: 'Meditect', status: 'active', computer_name: 'PC', last_received_at: ago(30), last_rows: 6062, last_problem: '', last_seen_at: ago(1), schedule: { days: [1, 2, 3, 4, 5, 6, 7], time: '06:00' }, match: {}, ...over });

(async () => {
  const browser = await chromium.launch(LAUNCH);
  const open = async ({ lang = 'en', theme = 'light', vw = 1440, activity = 'pharmacie', row = PC(), clock = 0, down = false } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: vw, height: vw < 500 ? 844 : 1000 } });
    const p = await ctx.newPage(); p._errors = []; p._asked = 0; p._alerts = 0; p._row = row; p._refuse = false; p.on('pageerror', e => p._errors.push(e.message));
    await p.route(/onrender\.com\//, r => {
      const req = r.request(), u = new URL(req.url());
      if (u.pathname === '/connections') return down ? json(r, { success: false }, 503) : json(r, { success: true, persisted: true, mail_open: true, connections: p._row ? [p._row] : [], now: new Date().toISOString() });
      if (u.pathname === '/connections/c1' && req.method() === 'PATCH') {
        if (p._refuse) return json(r, { success: false, error_code: 'connections_unavailable' }, 503);
        p._asked += JSON.parse(req.postData()).run_now === true;
        p._row = { ...p._row, schedule: { days: [1], time: '06:00', run_now: new Date().toISOString() } };
        return json(r, { success: true, schedule: p._row.schedule });
      }
      if (u.pathname === '/alerts') { p._alerts++; return json(r, []); }
      return json(r, { recommendations: [], assignments: [], contractors: [] });
    });
    await p.addInitScript(([ls, skew]) => {
      if (skew) { const real = Date.now; Date.now = () => real() + skew; }
      if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.clear(); for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v); }
    }, [{ sentria_onboarded: 'true', sentria_company_name: 'Acme', sentria_sector: 'health', sentria_sectors: '["health"]', sentria_business_type: activity, sentria_language: lang, sentria_theme: theme }, clock]);
    await signedIn(p, 'u-1', 'a@b.c', { plan: 'pro' });
    await p.goto(APP_URL, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    return { p, ctx, strip: p.getByTestId('stock-list'), get: p.getByTestId('stock-list-get') };
  };
  const text = async l => (await l.innerText()).replace(/\s+/g, ' ');
  const shot = (p, name) => p.screenshot({ path: path.join(SHOTS, `stocklist-${name}.png`) });

  console.log('== a press, a wait, a new list');
  { const { p, ctx, strip, get } = await open();
    pass(/Stock list from (today|yesterday), \d\d:\d\d 6,062 rows from Meditect/.test(await text(strip)), 'it says how old the list is: ' + await text(strip));
    const box = await strip.boundingBox();
    pass(box.y < 250, 'it is the first thing on the dashboard (y ' + Math.round(box.y) + ')');
    await shot(p, 'fresh-light');
    p._refuse = true; await get.click(); await p.waitForTimeout(500);
    pass(await strip.getByRole('alert').isVisible() && await strip.getAttribute('data-state') === 'fresh', 'a request that was not saved says so and does not pretend to work');
    p._refuse = false; await get.click(); await p.waitForTimeout(600);
    pass(p._asked === 1 && await strip.getAttribute('data-state') === 'working' && await get.isDisabled(), 'one press asks once and shows the wait');
    pass(/Takes about 5 minutes/.test(await text(strip)), 'it says how long');
    await shot(p, 'working-light');
    const before = p._alerts;
    p._row = { ...p._row, last_received_at: new Date().toISOString(), last_rows: 6063 };
    await p.waitForTimeout(11500);
    pass(await strip.getAttribute('data-state') === 'fresh' && /6,063/.test(await text(strip)), 'the new list shows by itself');
    pass(p._alerts > before, 'and the alerts are read again');
    pass(p._errors.length === 0, 'no page errors ' + p._errors.join('|')); await ctx.close(); }

  console.log('== when it does not come');
  const asked = ago(2);
  const states = [
    ['failed', PC({ schedule: { run_now: asked, run_failed: asked, run_code: 'connector_site_unreachable' }, last_received_at: ago(3000) }), /did not come.*website does not open.*Last list: \d+ \w+, \d\d:\d\d\./, 'Try again'],
    ['failed', PC({ schedule: { run_now: asked, run_failed: asked, run_code: 'connector_login_failed' } }), /refused the sign-in.*type the password again/, null],
    ['failed', PC({ schedule: { run_now: ago(20) }, last_received_at: ago(90) }), /did not say why/, 'Try again'],
    ['failed', PC({ status: 'held', last_problem: 'feed_columns_held' }), /Open Sites, then Connect my software/, null],
    ['offline', PC({ last_seen_at: ago(40) }), /does not answer.*on and has internet/, null],
    ['waiting', PC({ last_received_at: null, last_rows: null }), /No stock list yet/, 'Get new list'],
  ];
  await Promise.all(states.map(async ([state, row, words, button], i) => {
    const { p, ctx, strip, get } = await open({ row });
    pass(await strip.getAttribute('data-state') === state && words.test(await text(strip)), `${state}: ${await text(strip)}`);
    pass(button ? await get.innerText() === button : await get.count() === 0, button ? `the button says ${button}` : 'no button that cannot help');
    await shot(p, `state-${i}`); await ctx.close();
  }));
  { const { ctx, strip } = await open({ clock: 20 * 60_000 });
    pass(await strip.getAttribute('data-state') === 'fresh', 'a computer whose clock is 20 minutes ahead still reads right'); await ctx.close(); }

  console.log('== where it is absent');
  for (const [name, o] of [['no Connector', { row: null }], ['an email connection', { row: PC({ kind: 'email' }) }], ['a code not typed yet', { row: PC({ status: 'waiting', computer_name: '' }) }], ['another activity', { activity: 'veterinaire' }], ['the server does not answer', { down: true }]]) {
    const { p, ctx, strip } = await open(o);
    pass(await strip.count() === 0 && p._errors.length === 0, name); await ctx.close(); }

  console.log('== French, dark, phone');
  for (const [name, o] of [['fr-phone', { lang: 'fr', vw: 390 }], ['fr-dark', { lang: 'fr', theme: 'dark' }]]) {
    const { p, ctx, strip, get } = await open(o);
    pass(/Liste de stock d'(aujourd'hui|hier), \d\d:\d\d/.test(await text(strip)) && await get.innerText() === 'Recevoir la nouvelle liste', name + ': ' + await text(strip));
    pass(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), 'nothing scrolls sideways');
    await shot(p, name); await ctx.close(); }

  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
