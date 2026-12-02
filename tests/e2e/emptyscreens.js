// A brand-new account sees an honest empty app, and the page's Content-Security-Policy is on.
//  - Every sidebar screen shows words and an explanation when the account holds no data, never a blank area.
//  - Tracking says "No data yet" for such an account, not "Everything here is under control" (L4: an empty
//    board is only good news when the data behind it is recent). With a recent stamp and nothing urgent it may.
//  - The CSP header is report-only, names the hosts the app uses, and a full pass over the screens raises no
//    violation, so it can be made enforcing later without breaking a screen.
const { LAUNCH, APP_URL } = require('./env');
const { chromium } = require('playwright');
const { signedIn } = require('./auth-mock');
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };
const json = (r, b) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
const stamp = (days) => { const at = new Date(Date.now() - days * 86400000).toISOString(); return { sector: 'health', scope: 'pharmacie', last_upload_at: at, age_days: days, stale: false, rows_processed: 10, alerts_fired: 0 }; };

async function open(browser, { lang = 'en', freshness = [], width = 1440 } = {}) {
  const p = await browser.newPage({ viewport: { width, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 120)));
  await p.route(/\/freshness/, (r) => json(r, { freshness, persisted: true, stale_after_days: 7 }));
  await p.route(/\/alerts(\?|$)/, (r) => json(r, []));
  await p.route(/\/recommendations/, (r) => json(r, { recommendations: [] }));
  await p.route(/\/(assignments|contractors)/, (r) => json(r, { assignments: [], contractors: [] }));
  await p.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => { try { sessionStorage.setItem('v', (sessionStorage.getItem('v') || '') + e.effectiveDirective + ' ' + e.blockedURI + '\n'); } catch {} });
  });
  await p.addInitScript((l) => {
    if (!sessionStorage.getItem('x')) {
      sessionStorage.setItem('x', 1); localStorage.clear();
      Object.entries({ sentria_onboarded: '1', sentria_language: l, sentria_sector: 'health', sentria_sectors: '["health"]', sentria_company_name: 'New Pharmacy' }).forEach(([k, v]) => localStorage.setItem(k, v));
    }
  }, lang);
  await signedIn(p);
  await p.goto(APP_URL, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  return { p, errs };
}

(async () => {
  const b = await chromium.launch(LAUNCH);

  console.log('== the header');
  const res = await (await b.newPage()).goto(APP_URL, { waitUntil: 'load' });
  const h = res.headers();
  const csp = h['content-security-policy-report-only'] || '';
  pass(!!csp && !h['content-security-policy'], 'a Content-Security-Policy-Report-Only header, and no enforcing one yet');
  pass(/frame-ancestors 'none'/.test(csp) && /object-src 'none'/.test(csp) && /base-uri 'self'/.test(csp), "frame-ancestors, object-src and base-uri are closed");
  pass(!/unsafe-eval/.test(csp) && !/(^|;)\s*default-src[^;]*\*/.test(csp), 'no unsafe-eval, no wildcard default-src');
  pass(['supabase.co', 'onrender.com', 'posthog.com', 'sentry.io', 'js.stripe.com'].every((x) => csp.includes(x)), 'it names the hosts the app talks to');

  for (const lang of ['en', 'fr']) {
    console.log(`== a new account, ${lang}`);
    const { p, errs } = await open(b, { lang });
    const names = await p.evaluate(() => [...document.querySelectorAll('aside nav button')].map((x) => x.innerText.trim()).filter(Boolean));
    pass(names.length >= 10, `${names.length} screens in the sidebar`);
    const thin = [];
    for (const n of names) {
      await p.locator('aside nav button', { hasText: n }).first().click({ force: true }).catch(() => {});
      await p.waitForTimeout(700);
      const t = await p.evaluate(() => (document.querySelector('main')?.innerText || '').replace(/\s+/g, ' ').trim());
      if (t.length < 60) thin.push(`${n} (${t.length})`);
      if (/^(Suivi|Tracking)$/.test(n)) {
        const no = /Pas encore de donn|No data yet/.test(t);
        const lie = /sous contr|under control/i.test(t);
        pass(no && !lie, `Tracking: ${no ? 'says no data yet' : 'does not say no data yet'}${lie ? ', and claims all is under control' : ''}`);
      }
    }
    pass(thin.length === 0, `every screen has words, not a blank area${thin.length ? ': ' + thin.join(', ') : ''}`);
    pass(errs.length === 0, `no page errors${errs.length ? ': ' + errs.join(' | ') : ''}`);
    const v = await p.evaluate(() => (sessionStorage.getItem('v') || '').split('\n').filter(Boolean));
    pass(v.length === 0, `no Content-Security-Policy violation on any screen${v.length ? ': ' + [...new Set(v)].slice(0, 4).join(' | ') : ''}`);
    await p.close();
  }

  console.log('== an account with recent data and nothing urgent');
  const { p, errs } = await open(b, { freshness: [stamp(1)] });
  await p.locator('aside nav button', { hasText: /^Tracking$/ }).first().click({ force: true });
  await p.waitForTimeout(900);
  const t = await p.evaluate(() => (document.querySelector('main')?.innerText || '').replace(/\s+/g, ' '));
  pass(/Nothing urgent here/.test(t) && /under control/.test(t) && !/No data yet/.test(t), 'Tracking may say all is under control when the data is recent');
  pass(errs.length === 0, 'no page errors');

  await b.close();
  console.log(fails ? `\n${fails} failed` : '\nall passed');
  process.exit(fails ? 1 : 0);
})();
