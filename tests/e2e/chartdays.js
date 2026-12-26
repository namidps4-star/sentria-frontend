// ALERT-DAYS: each morning's stock list ends the alerts of the one before, and /alerts sends only those that stand. The graph,
// the small lines on the tiles and the report's curve must keep the earlier days, which come from GET /alerts/days. When that
// answer is missing (an API from before it) the graph shows what stands, and a day later than midnight is the person's own.
const { chromium } = require('playwright');
const { LAUNCH, APP_URL } = require('./env');
const { signedIn } = require('./auth-mock');
let fails = 0; const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ZONE = 'Africa/Porto-Novo';
const dayAgo = n => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(new Date(Date.now() - n * 864e5));

// Today's list: three alerts stand. The six days before had more, all ended since.
const alerts = ['Doliprane 1 g', 'Zinc 20 mg', 'Xalatan'].map((equipment, i) => ({ id: i + 1, equipment, sector: 'health', business_type: 'pharmacie', alert_key: i ? 'health.stock.low' : 'health.stock.critical_low', severity: i ? 'WARNING' : 'CRITICAL', message: 'MSG ' + equipment, risk_score: 60, date: new Date().toISOString(), params: [['stock', 1]] }));
const PAST = [14, 9, 11, 6, 12, 8]; // six days ago ... yesterday, warnings; two critical each day besides
const row = (day, count, more) => ({ day, sector: 'health', business_type: 'pharmacie', alert_key: 'health.stock.low', severity: 'WARNING', count, week: 1, value: null, currency: null, estimate: false, ...more });
const CRIT = { alert_key: 'health.stock.critical_low', severity: 'CRITICAL' };
const days = [...PAST.flatMap((n, i) => [row(dayAgo(6 - i), n), row(dayAgo(6 - i), 2, CRIT)]), row(dayAgo(0), 2), row(dayAgo(0), 1, CRIT)];
const WANT = [...PAST.map(n => n + 2), 3];

(async () => {
  const b = await chromium.launch(LAUNCH);
  const open = async ({ lang = 'en', theme = 'light', vw = 1440, past = { persisted: true, days }, status = 200, delay = 0 } = {}) => {
    const ctx = await b.newContext({ viewport: { width: vw, height: 950 }, locale: lang === 'fr' ? 'fr-FR' : 'en-US', timezoneId: ZONE });
    const p = await ctx.newPage(); p._errors = []; p._asked = []; p.on('pageerror', e => p._errors.push(e.message));
    await p.route(/onrender\.com\//, async r => {
      const url = new URL(r.request().url());
      if (url.pathname === '/alerts/days') { p._asked.push(Object.fromEntries(url.searchParams)); if (delay) await new Promise(f => setTimeout(f, delay)); }
      const body = url.pathname === '/alerts' ? alerts : url.pathname === '/alerts/days' ? (url.searchParams.get('q') ? { persisted: true, days: [row(dayAgo(1), 1), row(dayAgo(0), 1)] } : past) : { recommendations: [], assignments: [], contractors: [] };
      return r.fulfill({ status: url.pathname === '/alerts/days' ? status : 200, contentType: 'application/json', body: JSON.stringify(body) }).catch(() => {});
    });
    await p.addInitScript(v => { for (const [k, x] of Object.entries(v)) localStorage.setItem(k, x); }, { sentria_onboarded: 'true', sentria_company_name: 'Acme', sentria_sector: 'health', sentria_sectors: '["health"]', sentria_business_type: 'pharmacie', sentria_equipment: '["stocks","cold-chain","expiry","medications"]', sentria_language: lang, sentria_theme: theme, sentria_timezone: 'wat' });
    await signedIn(p, 'u-1', 'ama@acme.test', { plan: 'pro' }); await p.goto(APP_URL); await p.locator('#alerts-table tbody tr').first().waitFor();
    return { p, ctx };
  };
  const chart = p => p.locator('[data-tour="trend"]');
  const bars = async p => { await chart(p).locator('[data-chart]').waitFor(); return p.locator('[data-tour="trend"] [data-bar]').evaluateAll(e => e.map(x => Number(x.getAttribute('data-bar')))); };
  // Whether a tile's line moves: a flat one has every point at one height.
  const moves = p => p.locator('main [data-sparkline] path').evaluateAll(els => els.map(e => { const n = e.getAttribute('d').match(/-?\d+(\.\d+)?/g).map(Number); return new Set(n.filter((_, i) => i % 2)).size > 1; }));

  const kept = async () => {
    console.log('== yesterday stays beside today');
    const { p, ctx } = await open();
    const seen = await bars(p);
    pass(eq(seen, WANT), `seven bars, though only today's three alerts are on screen (${seen})`);
    pass(await p.locator('#alerts-table tbody tr').count() === 3, 'the list still holds the three that stand, and no more');
    pass(p._asked[0].tz === ZONE && p._asked[0].days === '90', `asked in the person's own time zone (${JSON.stringify(p._asked[0])})`);
    const tiles = p.locator('main .rounded-3xl', { has: p.locator('[data-sparkline]') });
    const line = (await moves(p));
    pass(line.length >= 4 && line[1] === true, `the line of the low stock tile moves with the days (${line})`);
    pass(/1/.test(await tiles.nth(0).innerText()), 'the tile still counts what stands now');
    await chart(p).evaluate(e => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(1500);
    await p.screenshot({ path: 'chartdays-light.png' });

    await p.locator('header input[type=search]').fill('zinc'); await p.waitForTimeout(900);
    pass(p._asked.at(-1).q === 'zinc' && eq((await bars(p)).slice(-2), [1, 1]), 'a search is counted in the past too');
    pass(p._asked.filter(a => a.q).length === 1, 'and asked once, not at every letter');
    pass(p._errors.length === 0, 'no page errors ' + p._errors.join('|'));
    await ctx.close();
  };

  const without = async () => {
    console.log('== when the past cannot be read');
    for (const [name, o] of [['an API from before it', { status: 404, past: { detail: 'Not Found' } }], ['the count failed', { past: { persisted: false, days: [] } }], ['a strange answer', { past: [] }]]) {
      const { p, ctx } = await open(o); const seen = await bars(p);
      pass(eq(seen, [0, 0, 0, 0, 0, 0, 3]) && p._errors.length === 0, `${name}: the graph shows what stands (${seen})`);
      await ctx.close();
    }
    const { p, ctx } = await open({ delay: 2500 });
    pass(await p.locator('[data-chart-skeleton]').count() === 1 && await chart(p).locator('[data-chart]').count() === 0, 'while it is read: a placeholder, not a wrong graph');
    pass(eq(await bars(p), WANT), 'then the seven bars');
    await ctx.close();
  };

  const report = async () => {
    console.log('== the report');
    const { p, ctx } = await open(); await p.locator('aside').getByRole('button', { name: /^Report$/ }).click();
    await p.getByRole('tab', { name: 'The figures' }).click(); await p.waitForTimeout(1200);
    const last = p._asked.at(-1), text = (await p.locator('main').innerText()).replace(/\s+/g, ' ');
    pass(last.days === '14' && last.tz === 'Africa/Lagos', `two weeks, in the company's time zone (${JSON.stringify(last)})`);
    pass(/\b14 alerts this week/.test(text) && !/\b75\b/.test(text), 'each alert counts once in the week, not once a day: ' + (text.match(/\d+ alerts this week/) || [])[0]);
    await p.screenshot({ path: 'chartdays-report.png' });
    pass(p._errors.length === 0, 'no page errors ' + p._errors.join('|'));
    await ctx.close();
  };

  const looks = async () => {
    console.log('== French, dark, phone');
    const { p, ctx } = await open({ lang: 'fr', theme: 'dark', vw: 390 });
    pass(eq(await bars(p), WANT), 'the same bars');
    await chart(p).evaluate(e => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(1500);
    pass(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'nothing sticks out');
    await p.screenshot({ path: 'chartdays-dark-390-fr.png' });
    await ctx.close();
  };

  await Promise.all([kept(), without(), report(), looks()].map(t => t.catch(e => pass(false, String(e.message).slice(0, 300)))));
  await b.close(); process.exit(fails ? 1 : 0);
})();
