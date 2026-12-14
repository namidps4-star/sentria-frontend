// The Dashboard's Silent clients block (H-WHOLE-SILENT): pharmacies that stopped ordering at their usual rhythm, worst first, with the call to make.
const { LAUNCH, APP_URL } = require('./env');
const { chromium } = require('playwright');
const { signedIn } = require('./auth-mock');
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };
const shot = n => `silentclients-${n}.png`;
const now = Date.now();
const KEY = 'health.wholesale.client_silent';
const silent = (id, client, days, usual, value, severity = 'WARNING') => ({
  id, equipment: client, sector: 'health', business_type: 'grossiste-pharma', severity, date: new Date(now - 3600e3).toISOString(), alert_key: KEY, risk_score: null,
  message: `${client} has not ordered for ${days} days but usually orders every ${usual} days`,
  params: [['client', client], ['days', days], ['usual', usual], ...(value === null ? [] : [['value', value], ['currency', 'XOF']])],
});
const ALPHA = silent(1, 'Pharmacie Alpha', 21, 7, 450000);
const BETA = silent(2, 'Pharmacie Beta', 40, 10, 300000, 'CRITICAL');
const GAMMA = silent(3, 'Pharmacie Gamma', 12, 6, null);
const OTHER = { id: 9, equipment: 'Amoxicillin', sector: 'health', business_type: 'grossiste-pharma', severity: 'WARNING', date: new Date(now - 7200e3).toISOString(), alert_key: 'wholesaler.stock.low', risk_score: 40, message: 'Low stock' };
const PHARMACY = { ...ALPHA, id: 10, business_type: 'pharmacie', equipment: 'Other company', params: [['client', 'Other company'], ['days', 30], ['usual', 7]] };
const REC = { id: 'r1', equipment: 'Pharmacie Alpha', sector: 'health', severity: 'WARNING', date: ALPHA.date, message: ALPHA.message, alert_key: KEY, task_key: `Pharmacie Alpha-${KEY}`, recommended_action: 'Call this pharmacy today to find out why it stopped ordering: a quiet pharmacy is often buying from another wholesaler.', action_category: 'sales' };
const REC_FR = 'Appeler cette pharmacie aujourd\'hui pour savoir pourquoi elle ne commande plus : une pharmacie silencieuse s\'approvisionne souvent chez un autre grossiste.';
const REP = { id: 'c1', name: 'Awa Diop', role: 'Sales rep', phone: null, email: null, availability: 'available', note: null, active: true, open_assignments: 0, sms_ready: false };
const LS = { sentria_language: 'en', sentria_onboarded: 'true', sentria_company_name: 'Atlantis', sentria_sector: 'health', sentria_sectors: '["health"]', sentria_business_type: 'grossiste-pharma' };

(async () => {
  const b = await chromium.launch(LAUNCH);
  const open = async ({ alerts = [ALPHA, BETA, GAMMA, OTHER], recs = [REC], assignments = [], vw = 1440, theme = 'light', lang = 'en', plan = 'business', alertsFail = false } = {}) => {
    const p = await b.newPage({ viewport: { width: vw, height: 900 }, locale: 'en-US' });
    p._errs = []; p._calls = []; p._puts = []; p._rows = assignments.slice();
    p.on('pageerror', e => p._errs.push(e.message));
    await p.route(/onrender\.com\//, r => {
      const req = r.request(); const u = new URL(req.url()); p._calls.push(`${req.method()} ${u.pathname}`);
      const send = (body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
      if (req.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
      if (u.pathname === '/alerts') return alertsFail ? send({ detail: 'down' }, 500) : send(alerts);
      if (u.pathname === '/recommendations') return send({ recommendations: u.searchParams.get('lang') === 'fr' ? recs.map(x => ({ ...x, recommended_action: REC_FR })) : recs });
      if (u.pathname === '/assignments' && req.method() === 'GET') return send({ assignments: p._rows });
      if (u.pathname === '/assignments' && req.method() === 'PUT') { const body = JSON.parse(req.postData()); p._puts.push(body); p._rows = p._rows.filter(x => x.task_key !== body.task_key).concat([body]); return send({ assignment: body }); }
      if (u.pathname === '/contractors') return send({ contractors: [REP] });
      if (u.pathname === '/sites') return send({ sites: [], persisted: true, max_sites: 50 });
      return send({ recommendations: [], assignments: [], contractors: [] });
    });
    await p.addInitScript(ls => { if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.clear(); Object.entries(ls).forEach(([k, v]) => localStorage.setItem(k, v)); } }, { ...LS, sentria_theme: theme, sentria_language: lang });
    await signedIn(p, 'u', 'a@b.c', { plan }); await p.goto(APP_URL); await p.waitForTimeout(1800);
    if (vw < 1024) { await p.getByRole('button', { name: /menu/i }).first().click(); await p.waitForTimeout(300); }
    await p.locator('aside nav button', { hasText: /Dashboard|Tableau de bord/ }).click(); await p.waitForTimeout(2200);
    await p.evaluate(() => document.querySelectorAll('.t-enter').forEach(e => { e.style.animation = 'none'; e.style.opacity = '1'; }));
    return p;
  };
  const text = async l => (await l.innerText()).replace(/\s+/g, ' ');

  console.log('== three silent pharmacies, one other alert');
  let p = await open();
  const block = p.getByTestId('silent-clients');
  pass(await block.count() === 1, 'the block shows for a pharma wholesaler');
  const t = await text(block);
  pass(/Silent clients/.test(t) && /Clients who stopped ordering at their usual rhythm, worst first\./.test(t), 'heading and lead');
  const cards = block.getByTestId('silent-card');
  pass(await cards.count() === 3, 'one card per silent pharmacy, the stock alert is not one');
  const names = await cards.evaluateAll(els => els.map(e => e.querySelector('p.font-heading')?.textContent));
  pass(JSON.stringify(names) === JSON.stringify(['Pharmacie Beta', 'Pharmacie Alpha', 'Pharmacie Gamma']), 'critical first, then the longest silence against the usual rhythm: ' + names);
  pass(await text(block.getByTestId('silent-total')) === '750,000' && /XOF/.test(await text(block.getByTestId('silent-hero'))), 'the hero adds the priced pharmacies: 750,000 XOF');
  pass(/1 with no amount in the file/.test(await text(block.getByTestId('silent-hero'))), 'and says one pharmacy has no amount');
  pass(await text(block.getByTestId('silent-count')) === '3' && /clients stopped ordering/.test(t), 'the count of silent clients');
  const crit = await text(block.getByTestId('silent-critical')); const watch = await text(block.getByTestId('silent-watch'));
  pass(/Critical 1/i.test(crit) && /To watch 2/i.test(watch), `the bar splits critical and to watch: ${crit} / ${watch}`);
  const alpha = cards.nth(1);
  const at = await text(alpha);
  pass(/Watch/.test(at) && /21 days silent/.test(at) && /At stake a month/i.test(at) && /450,000 XOF/.test(at) && /Silent for 21 days, usually every 7/.test(at), 'a card says how long, the usual rhythm and the money: ' + at.slice(0, 160));
  pass(/a quiet pharmacy is often buying from another wholesaler/.test(await text(alpha.getByTestId('silent-action'))), 'Do this carries the API recommended action');
  pass(/Critical/.test(await text(cards.nth(0))), 'the critical card is tagged Critical');
  const gamma = await text(cards.nth(2));
  pass(!/At stake a month/i.test(gamma) && /Call this pharmacy today/.test(gamma), 'a pharmacy with no amount shows no money line and still says what to do');
  pass(await alpha.getByTestId('silent-assign').isVisible() && await alpha.getByTestId('silent-called').isVisible(), 'both buttons are visible without a hover');
  const box = await cards.evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().top)));
  pass(box[0] === box[1] && box[1] === box[2], 'three cards per row on desktop');
  await block.scrollIntoViewIfNeeded(); await block.screenshot({ path: shot('light') });

  console.log('== assign a rep');
  await alpha.getByTestId('silent-assign').click(); await p.waitForTimeout(600);
  pass(await alpha.getByTestId('silent-dispatch').isVisible() && /Awa Diop/.test(await text(alpha.getByTestId('silent-dispatch'))), 'the dispatch panel opens with the reps');
  pass(p._calls.includes('GET /contractors'), 'the people are read');
  await alpha.getByTestId('silent-dispatch').getByRole('button', { name: /Awa Diop/ }).first().click(); await p.waitForTimeout(800);
  const put = p._puts.find(x => x.task_key === `Pharmacie Alpha-${KEY}`);
  pass(put && JSON.stringify(put.contractor_ids) === '["c1"]' && put.status === 'in_progress', 'the rep is saved on the task the board tracks: ' + JSON.stringify(put));
  await alpha.screenshot({ path: shot('assigned') });

  console.log('== mark as called');
  const beta = cards.nth(0);
  await beta.getByTestId('silent-called').click(); await p.waitForTimeout(800);
  const done = p._puts.find(x => x.task_key === `Pharmacie Beta-${KEY}`);
  pass(done && done.status === 'done', 'Mark as called closes the task: ' + JSON.stringify(done));
  pass(await beta.getAttribute('data-called') === '' && /Called/.test(await text(beta)) && await beta.getByTestId('silent-called').count() === 0, 'the card reads Called, its buttons go');
  pass(p._errs.length === 0, 'no page errors ' + p._errs.join('|'));
  await p.close();

  console.log('== a task already done');
  p = await open({ assignments: [{ task_key: `Pharmacie Alpha-${KEY}`, status: 'done', priority: 'medium', deadline: null, contractor_ids: [] }] });
  pass(await p.getByTestId('silent-card').nth(1).getAttribute('data-called') === '', 'a pharmacy already called reads Called on load');
  await p.close();

  console.log('== another activity');
  p = await open({ alerts: [PHARMACY, OTHER] });
  pass(await p.getByTestId('silent-card').count() === 0, 'an alert recorded for another activity does not show as a silent client');
  await p.close();

  console.log('== free plan');
  p = await open({ plan: 'decouverte' });
  const lite = await text(p.getByTestId('silent-clients'));
  pass(!/XOF|450,000|750,000/.test(lite), 'no amount anywhere on the free plan');
  pass(/Amounts come with Pro/.test(lite) && /Comes with Pro/.test(lite), 'the money is replaced by a Pro line');
  const order = await p.getByTestId('silent-card').evaluateAll(els => els.map(e => e.querySelector('p.font-heading')?.textContent));
  pass(order[0] === 'Pharmacie Beta' && order[1] === 'Pharmacie Alpha', 'the order does not depend on the money');
  await p.close();
  p = await open({ plan: 'decouverte', alerts: [GAMMA] });
  pass(!/Pro/.test(await text(p.getByTestId('silent-clients'))), 'no Pro line when the file has no amounts at all');
  pass(await text(p.getByTestId('silent-total')) === '1', 'the hero counts the clients instead');
  await p.close();

  console.log('== nothing silent, and not measured');
  p = await open({ alerts: [OTHER], recs: [] });
  const empty = await text(p.getByTestId('silent-clients'));
  pass(/No client has stopped ordering/.test(empty) && /order_date/.test(empty) && await p.getByTestId('silent-not-measured').count() === 0, 'measured and empty: says so and names the column');
  await p.close();
  p = await open({ alertsFail: true, recs: [] });
  pass(await p.getByTestId('silent-card').count() === 0, 'no card when the alerts did not answer');
  const nm = p.getByTestId('silent-not-measured');
  pass(await nm.count() === 1 && !/No client has stopped/.test(await text(p.getByTestId('silent-clients'))), 'alerts down: Not measured, never "no silent clients"');
  await p.close();

  console.log('== French, dark, 390 px');
  p = await open({ lang: 'fr', theme: 'dark' });
  const fr = await text(p.getByTestId('silent-clients'));
  pass(/Clients silencieux/.test(fr) && /En jeu par mois/i.test(fr) && /À faire/i.test(fr) && /Confier à un commercial/.test(fr) && /Marquer comme appelé/.test(fr) && /jours sans commande/.test(fr) && /À surveiller/.test(fr), 'the block is French');
  pass(!/Silent clients|At stake|Do this|Assign a rep|Mark as called|days silent|Call this pharmacy/i.test(fr), 'no English left in French');
  pass(/chez un autre grossiste/.test(fr), 'the action comes from the API in French');
  await p.getByTestId('silent-clients').scrollIntoViewIfNeeded(); await p.getByTestId('silent-clients').screenshot({ path: shot('dark-fr') });
  await p.close();

  p = await open({ vw: 390 });
  pass(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scroll at 390 px');
  const lefts = await p.getByTestId('silent-card').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().left)));
  const tops = await p.getByTestId('silent-card').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().top)));
  pass(new Set(lefts).size === 1 && tops[0] < tops[1] && tops[1] < tops[2], 'one column at 390 px');
  pass(await p.getByTestId('silent-clients').evaluate(el => ![...el.querySelectorAll('*')].some(n => n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).overflowX !== 'visible')), 'nothing inside the block scrolls or is cut');
  await p.getByTestId('silent-hero').scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollBy(0, -120)); await p.waitForTimeout(200); await p.screenshot({ path: shot('390') });
  await p.close();

  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
