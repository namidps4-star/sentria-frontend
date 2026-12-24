// The top bar: on every page, at six widths and in both languages, nothing covers the title and no title is cut.
const { LAUNCH, APP_URL } = require('./env');
const { chromium } = require('playwright');
const { signedIn } = require('./auth-mock');
const { everyPage, openOne } = require('./open-page');
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };

/** What is wrong in the bar as drawn: a cut title, two neighbours that touch, or something past the edge. */
const faults = () => {
  const bar = document.querySelector('header'), h1 = bar.querySelector('h1'), out = [];
  // Not scrollWidth: it is rounded, and a tenth of a pixel is enough for the dots to appear.
  const words = document.createRange(); words.selectNodeContents(h1);
  if (words.getBoundingClientRect().width > h1.getBoundingClientRect().width) out.push('title cut');
  const chip = bar.querySelector('[data-testid="workspace-context"]');
  const parts = [['title', h1], ['chip', chip], ...[...bar.children].slice(2).map((el, i) => [`control ${i + 1}`, el])]
    .map(([name, el]) => [name, el?.getBoundingClientRect()]).filter(([, r]) => r && r.width > 0);
  for (let i = 1; i < parts.length; i++) if (parts[i][1].left < parts[i - 1][1].right) out.push(`${parts[i][0]} over ${parts[i - 1][0]}`);
  if (parts.at(-1)[1].right > innerWidth) out.push('past the edge');
  return out;
};

(async () => {
  const browser = await chromium.launch(LAUNCH);
  const one = async (lang, theme) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage();
    await p.route(/onrender\.com\//, r => {
      const path = new URL(r.request().url()).pathname;
      const body = path === '/alerts' ? [] : path === '/sites' ? { sites: [{ id: 's1', name: 'Cotonou', location: 'Cotonou, Bénin' }], persisted: true, max_sites: 50 } : { recommendations: [], assignments: [], contractors: [] };
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: JSON.stringify(body) });
    });
    await p.addInitScript(ls => { if (!sessionStorage.x) { sessionStorage.x = 1; Object.entries(ls).forEach(([k, v]) => localStorage.setItem(k, v)); } }, { sentria_language: lang, sentria_theme: theme, sentria_onboarded: 'true', sentria_company_name: 'Atlantis', sentria_sector: 'health', sentria_sectors: '["health"]', sentria_business_type: 'pharmacie' });
    await signedIn(p, 'u', 'a@b.c', { plan: 'pro' }); await p.goto(APP_URL); await p.waitForTimeout(1200);
    const pages = await everyPage(p), wrong = [], seen = new Set();
    for (const page of pages) {
      await p.setViewportSize({ width: 1440, height: 900 }); await p.waitForTimeout(400); await openOne(p, page); await p.waitForTimeout(250);
      const title = await p.locator('header h1').innerText(); seen.add(title);
      for (const width of [1440, 1280, 1088, 1024, 768, 390]) {
        await p.setViewportSize({ width, height: 900 }); await p.waitForTimeout(260);
        for (const f of await p.evaluate(faults)) wrong.push(`${title} at ${width}: ${f}`);
        if (/Receiving check|Contrôle de réception/.test(title) && [1088, 768, 390].includes(width)) await p.screenshot({ path: `topbar-${lang}-${theme}-${width}.png` });
        if (/Receiving check|Contrôle de réception/.test(title) && width === 1440) pass(await p.getByTestId('workspace-context').isVisible(), `${lang}: with room, the chip still says what you monitor`);
      }
    }
    pass(seen.size > 8 && !wrong.length, `${lang}, ${theme}: ${seen.size} pages at 6 widths, no title covered or cut${wrong.length ? '\n        ' + wrong.join('\n        ') : ''}`);
    await ctx.close();
  };
  await Promise.all([one('en', 'light'), one('fr', 'dark')]);
  await browser.close();
  console.log(fails ? `\n${fails} failed` : '\nall passed'); process.exit(fails ? 1 : 0);
})();
