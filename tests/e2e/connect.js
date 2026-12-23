// Connect my software (F-CONNECT): the panel on the site page (tabs Email | API | Connector), the secret shown once,
// the list of connections with their states, the schedule, "Check the columns" for a held connection, and the
// "Check what was read" step for a PDF or photo. A fake API stands in for the backend; the answers follow
// api/routes_connections.py and api/routes_upload.py (check_only with read_by "model").
// English and French, light, dark and 390 px. Screenshots go to E2E_SHOTS (default: the working directory).
process.env.TZ = 'Europe/Paris';
const { chromium } = require('playwright');
const { LAUNCH, APP_URL } = require('./env');
const { signedIn } = require('./auth-mock');
const path = require('path');
const SHOTS = process.env.E2E_SHOTS || '.';
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };
const CORS = { 'access-control-allow-origin': '*' };

const ACCOUNT = { sentria_sector: 'health', sentria_sectors: '["health"]', sentria_business_type: 'pharmacie', sentria_departments: '{"health":["pharmacie"]}' };
const HOURS = h => new Date(Date.now() - h * 3600_000).toISOString();

const connection = (over = {}) => ({
  id: 'c-' + Math.random().toString(36).slice(2, 8), site_id: 's1', kind: 'api', label: '', status: 'waiting', secret_prefix: 'sk_ab12',
  senders: [], schedule: {}, computer_name: '', last_received_at: null, last_rows: null, last_problem: '', last_seen_at: null,
  created_at: HOURS(1), pair_expires_at: null,
  match: { slots: {}, confirmed: false, columns: [], proposal: null, changed: [], required: [] },
  ...over,
});

const SITE = { id: 's1', name: 'Pharmacie Centrale', location: 'Dakar', sector: 'health', status: 'offline', created_at: new Date().toISOString(), departments: ['pharmacie'], priorities: [], configured: true, alerts: 0, stats: null, sources: ['csv', 'api', 'erp', 'iot'].map(type => ({ type, wanted: false, connected: false, synced: false })) };
const HELD = connection({
  id: 'c-held', kind: 'connector', label: 'Meditect', status: 'held', computer_name: 'PHARMACIE-PC', last_received_at: HOURS(2), last_rows: 120,
  last_problem: 'feed_columns_changed', schedule: { days: [1, 2, 3, 4, 5], time: '06:00' },
  match: {
    slots: { medicine_name: 'Designation', stock_qty: 'Stock' }, confirmed: true, columns: ['Libelle', 'Qte', 'Ventes 30j'], changed: ['Designation', 'Stock'],
    required: ['medicine_name', 'stock_qty'],
    proposal: [
      { slot: 'medicine_name', column: 'Libelle', score: 0.9, how: 'name', status: 'matched' },
      { slot: 'stock_qty', column: 'Qte', score: 0.6, how: 'name', status: 'check' },
      { slot: 'sales_last_30_days', column: null, score: 0, how: 'none', status: 'none' },
    ],
  },
});

const READ = {
  success: true, outcome: 'accepted', read_by: 'model', file_columns: ['medicine_name', 'stock_qty'], suggested_mapping: {},
  read_rows: Array.from({ length: 7 }, (_, i) => ({ medicine_name: `Paracetamol ${500 + i}mg`, stock_qty: String(10 + i) })),
};

(async () => {
  const browser = await chromium.launch(LAUNCH);

  async function open({ lang = 'en', theme = 'light', vw = 1440, mailOpen = true, rows = [], read = null } = {}) {
    const ctx = await browser.newContext({ viewport: { width: vw, height: 900 }, timezoneId: 'Europe/Paris', locale: lang === 'fr' ? 'fr-FR' : 'en-US' });
    const p = await ctx.newPage(); p._errors = []; p._calls = []; p._uploads = [];
    p.on('pageerror', e => p._errors.push(e.message));
    const state = { rows: [...rows] };
    p._state = state;
    const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: CORS, body: JSON.stringify(body) });
    await p.route(/onrender\.com\//, async r => {
      const req = r.request(); const u = new URL(req.url()); const m = req.method();
      if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...CORS, 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
      const body = (() => { try { return JSON.parse(req.postData() || '{}'); } catch { return {}; } })();
      if (u.pathname === '/sites' && m === 'GET') return json(r, { sites: [SITE], persisted: true, max_sites: 50 });
      if (u.pathname.startsWith('/connections')) p._calls.push(`${m} ${u.pathname}`);
      if (u.pathname === '/connections' && m === 'GET') return json(r, { success: true, connections: state.rows, mail_open: mailOpen, persisted: true });
      if (u.pathname === '/connections' && m === 'POST') {
        if (body.kind === 'email' && !mailOpen) return json(r, { success: false, error_code: 'email_unconfigured' }, 409);
        const c = connection({ kind: body.kind, label: body.label || '', site_id: body.site_id, status: 'waiting', pair_expires_at: body.kind === 'connector' ? new Date(Date.now() + 1800_000).toISOString() : null });
        state.rows.push(c); p._created = body;
        const secret = body.kind === 'email' ? { address: 'feed-a1b2c3d4e5f6@in.sentria.test' } : body.kind === 'api' ? { key: 'sk_TESTKEYONLYSHOWNONCE' } : { pair_code: 'K7QM-2XPA' };
        return json(r, { success: true, connection: c, ...secret });
      }
      const mid = u.pathname.match(/^\/connections\/([^/]+)(\/mapping)?$/);
      if (mid && m === 'DELETE') { state.rows = state.rows.filter(c => c.id !== mid[1]); return json(r, { success: true }); }
      if (mid && m === 'PATCH') { p._patch = body; return json(r, { success: true }); }
      if (mid && mid[2] && m === 'POST') {
        p._mapping = body;
        state.rows = state.rows.map(c => c.id === mid[1] ? { ...c, status: 'active', last_problem: '', match: { ...c.match, slots: body.slots, changed: [], proposal: null } } : c);
        return json(r, { success: true });
      }
      if (u.pathname === '/upload') {
        if (u.searchParams.get('check_only') === 'true') return json(r, read && /%PDF/.test(req.postData() || '') ? read : { success: true, outcome: 'accepted', file_columns: [], suggested_mapping: {} });
        p._uploads.push(req.postData() || '');
        return json(r, { rows_processed: 7, alerts_fired: 0, saves_failed: 0 });
      }
      json(r, u.pathname === '/alerts' ? [] : u.pathname === '/freshness' ? { freshness: [], persisted: false, stale_after_days: 7 } : { recommendations: [], assignments: [], contractors: [] });
    });
    await p.addInitScript(l => { if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.clear(); for (const [k, v] of Object.entries(l)) localStorage.setItem(k, v); } },
      { sentria_language: lang, sentria_onboarded: 'true', sentria_company_name: 'Acme', sentria_theme: theme, ...ACCOUNT });
    await signedIn(p, 'u', 'ama@acme.test', { plan: 'business', isAdmin: true });
    await p.goto(APP_URL, { waitUntil: 'networkidle' }); await p.waitForTimeout(2200);
    return { p, ctx };
  }

  async function openPanel(p, vw, lang) {
    if (vw < 768) { await p.getByRole('button', { name: /(open|ouvrir).*(menu|navigation)/i }).first().click(); await p.waitForTimeout(400); }
    await p.locator('aside nav button, nav button', { hasText: /^Sites$/ }).locator('visible=true').first().click(); await p.waitForTimeout(600);
    await p.locator('main button', { hasText: 'Pharmacie Centrale' }).locator('visible=true').first().click(); await p.waitForTimeout(900);
    await p.getByTestId('site-connect-open').scrollIntoViewIfNeeded();
    await p.getByTestId('site-connect-open').click(); await p.waitForTimeout(700);
  }

  const noSideways = p => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
  const shot = (p, name) => p.screenshot({ path: path.join(SHOTS, `connect-${name}.png`) });

  for (const [name, theme, vw, lang] of [['light', 'light', 1440, 'en'], ['dark', 'dark', 1440, 'en'], ['phone', 'light', 390, 'en'], ['fr', 'light', 1440, 'fr'], ['fr-phone', 'dark', 390, 'fr']]) {
    console.log(`== ${name}`);
    const en = lang === 'en';
    const { p, ctx } = await open({ lang, theme, vw });
    await openPanel(p, vw, lang);
    const panel = p.getByTestId('connect-panel');
    pass(await panel.isVisible(), 'the Connect my software button opens the panel');
    pass(await p.getByTestId('connect-tab-email').isVisible() && await p.getByTestId('connect-tab-api').isVisible() && await p.getByTestId('connect-tab-connector').isVisible(), 'three tabs: email, API, Connector');
    pass(await p.getByTestId('connection-empty').isVisible(), 'the list says nothing is connected yet');
    await shot(p, `${name}-1-open`);

    // API tab: the key is shown once, and the list gets a row that says waiting.
    await p.getByTestId('connect-tab-api').click();
    pass((await p.getByTestId('feed-url').innerText()).endsWith('/feed'), 'the API tab shows the address to send to');
    await p.getByTestId('connect-make').click(); await p.waitForTimeout(700);
    pass((await p.getByTestId('connect-secret-value').innerText()) === 'sk_TESTKEYONLYSHOWNONCE', 'the key is shown after it is made');
    pass(p._created && p._created.kind === 'api' && p._created.sector === 'health' && !('company_id' in p._created), 'the request names kind and sector, never a company');
    pass(p._created && p._created.lang === lang, 'the request carries the language: ' + (p._created && p._created.lang));
    pass(await p.getByTestId('connection-row').count() === 1 && await p.getByTestId('connection-row').first().getAttribute('data-state') === 'waiting', 'the new connection is listed as waiting, not active');
    await shot(p, `${name}-2-key`);
    await p.getByTestId('connect-tab-email').click(); await p.waitForTimeout(200);
    pass(await p.getByTestId('connect-secret').count() === 0, 'the key is gone when the tab changes (shown once)');

    // Email tab.
    await p.getByTestId('connect-make').click(); await p.waitForTimeout(700);
    pass(/^feed-.+@in\.sentria\.test$/.test(await p.getByTestId('connect-secret-value').innerText()), 'the email tab shows the private address');

    // Connector tab: pairing code.
    await p.getByTestId('connect-tab-connector').click();
    await p.getByTestId('connect-make').click(); await p.waitForTimeout(700);
    pass((await p.getByTestId('connect-secret-value').innerText()) === 'K7QM-2XPA', 'the Connector tab shows the pairing code');
    const dl = p.getByTestId('connector-download');
    const href = await dl.getAttribute('href');
    pass(await dl.isVisible() && /^https:\/\/github\.com\/namidps4-star\/sentria-connector\/releases\/latest\/download\/SentriaConnector\.exe$/.test(href || ''), 'the Connector tab links the public Windows program');
    pass(/Download for Windows|Télécharger pour Windows/.test(await dl.innerText()), 'the download button is worded in the page language');
    const rows = p.getByTestId('connection-row');
    pass(await rows.count() === 3, 'three connections listed: ' + await rows.count());
    pass(/Connector|Connecteur/.test(await rows.last().innerText()), 'the code row points at the Connector');
    await shot(p, `${name}-3-pair`);
    pass(await noSideways(p), 'nothing scrolls sideways');

    // "Windows blocks it?": the warning stands before the step that lowers the computer's protection.
    pass(await p.getByTestId('blocked-open-setting').count() === 0, 'the Windows setting is not offered before the person says what they see');
    await p.getByTestId('blocked-blue').click();
    pass(/Run anyway|Exécuter quand même/.test(await p.getByTestId('blocked-blue-steps').innerText()), 'blue screen: Run anyway');
    pass(await p.evaluate(() => /Blue screen|Écran bleu/.test(document.activeElement.textContent)), 'the focus moves to the answer');
    await p.getByTestId('blocked-back').click();
    await p.getByTestId('blocked-smart').click();
    const setting = p.getByTestId('blocked-open-setting');
    pass(await setting.getAttribute('href') === 'windowsdefender://smartapp/', 'the button opens the Smart App Control page of Windows');
    const [warnAt, setAt] = [await p.getByTestId('blocked-warning').boundingBox(), await setting.boundingBox()];
    pass(warnAt && setAt && warnAt.y < setAt.y, 'the warning stands above the button');
    pass((en ? /whole computer/ : /tout l'ordinateur/).test(await p.getByTestId('blocked-warning').innerText()), 'the warning says it is for the whole computer, in the page language');
    await setting.scrollIntoViewIfNeeded();
    await shot(p, `${name}-4-blocked`);
    pass(await noSideways(p), 'the help does not scroll sideways');
    await p.getByTestId('blocked-back').click();

    // Remove asks first.
    await rows.first().getByTestId('connection-remove').click();
    pass(await rows.first().getByTestId('connection-remove-yes').isVisible(), 'remove asks for a confirmation first');
    await rows.first().getByTestId('connection-remove-yes').click(); await p.waitForTimeout(700);
    pass(await p.getByTestId('connection-row').count() === 2 && p._calls.some(c => c.startsWith('DELETE ')), 'confirming removes it');
    pass(p._errors.length === 0, 'no page errors ' + p._errors.join('|'));
    await ctx.close();
  }

  console.log('== email closed: the server says it is not set up');
  { const { p, ctx } = await open({ mailOpen: false });
    await openPanel(p, 1440, 'en');
    pass(await p.getByTestId('mail-closed').isVisible() && await p.getByTestId('connect-make').isDisabled(), 'the email tab says it is not open and cannot make an address');
    await p.getByTestId('connect-tab-api').click();
    pass(await p.getByTestId('connect-make').isEnabled(), 'the API tab still works');
    await ctx.close(); }

  for (const [name, theme, vw, lang] of [['held', 'light', 1440, 'en'], ['held-dark', 'dark', 1440, 'en'], ['held-phone', 'light', 390, 'en'], ['held-fr', 'light', 1440, 'fr']]) {
    console.log(`== a held Connector: ${name}`);
    const { p, ctx } = await open({ lang, theme, vw, rows: [HELD, connection({ id: 'c-ok', kind: 'api', label: 'Odoo', status: 'active', last_received_at: HOURS(3), last_rows: 40 }), connection({ id: 'c-late', kind: 'email', status: 'active', last_received_at: HOURS(80), last_rows: 10 })] });
    await openPanel(p, vw, lang);
    // the fake returns the same rows for every site; give them this site's id in the check
    const rows = p.getByTestId('connection-row');
    pass(await rows.count() === 3, 'three connections listed');
    const states = await rows.evaluateAll(els => els.map(e => e.getAttribute('data-state')));
    pass(states.join(',') === 'held,active,late', 'states: ' + states.join(','));
    pass(await p.getByTestId('schedule').count() === 1, 'the schedule shows for the Connector only');
    pass((await rows.first().innerText()).includes('PHARMACIE-PC'), 'the Connector row names the computer');
    pass(await rows.first().getByTestId('connection-now').isVisible(), 'Download now is there for a paired Connector');
    await rows.first().getByTestId('connection-now').click(); await p.waitForTimeout(500);
    pass(p._patch && p._patch.run_now === true, 'Download now asks the server for a run');
    await shot(p, `${name}-1-list`);

    await rows.first().getByTestId('connection-check').click(); await p.waitForTimeout(500);
    const cols = p.getByTestId('connect-columns');
    pass(await cols.isVisible(), 'Check the columns opens');
    pass(await p.getByTestId('col-medicine_name').inputValue() === 'Libelle' && await p.getByTestId('col-stock_qty').inputValue() === 'Qte', 'the proposal is already chosen');
    pass(await p.getByTestId('col-sales_last_30_days').inputValue() === '', 'a field with no match starts on None');
    const choices = await p.getByTestId('col-stock_qty').locator('option').allInnerTexts();
    pass(choices.length === 4 && choices.includes('Ventes 30j'), 'the choices are the file\'s column names only: ' + choices.join('|'));
    await shot(p, `${name}-2-columns`);
    pass(await noSideways(p), 'nothing scrolls sideways');
    await p.getByTestId('col-stock_qty').selectOption('Libelle'); await p.waitForTimeout(200);
    pass(await p.getByTestId('columns-confirm').isDisabled(), 'one column for two fields blocks Confirm');
    await p.getByTestId('col-stock_qty').selectOption('Qte'); await p.waitForTimeout(200);
    await p.getByTestId('col-medicine_name').selectOption(''); await p.waitForTimeout(200);
    pass(await p.getByTestId('columns-confirm').isDisabled(), 'a required field with no column blocks Confirm');
    await p.getByTestId('col-medicine_name').selectOption('Libelle'); await p.waitForTimeout(200);
    await p.getByTestId('columns-confirm').click(); await p.waitForTimeout(800);
    pass(p._mapping && p._mapping.slots.medicine_name === 'Libelle' && p._mapping.slots.stock_qty === 'Qte' && !('sales_last_30_days' in p._mapping.slots), 'Confirm sends only the chosen fields');
    pass(await p.getByTestId('connect-columns').count() === 0, 'the column screen closes');
    pass(await rows.first().getAttribute('data-state') === 'active', 'the connection is active again after the list reloads');
    pass(p._errors.length === 0, 'no page errors ' + p._errors.join('|'));
    await ctx.close();
  }

  for (const [name, theme, vw, lang] of [['read', 'light', 1440, 'en'], ['read-dark', 'dark', 1440, 'en'], ['read-phone', 'light', 390, 'en'], ['read-fr', 'light', 1440, 'fr']]) {
    console.log(`== a PDF or photo: Check what was read: ${name}`);
    const { p, ctx } = await open({ lang, theme, vw, read: READ });
    await p.setInputFiles('input[type=file]', { name: 'stock.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') });
    await p.waitForTimeout(1500);
    const rv = p.getByTestId('read-review');
    pass(await rv.isVisible(), 'a model-read file opens the review screen');
    pass(p._uploads.length === 0, 'nothing is saved before the person confirms');
    pass(await p.getByTestId('read-rows').locator('li').count() === 5, 'five rows to a page');
    pass(await p.getByTestId('read-0-medicine_name').inputValue() === 'Paracetamol 500mg', 'the rows are editable fields');
    await p.getByTestId('read-0-stock_qty').fill('99');
    await shot(p, `${name}-1-review`);
    pass(await noSideways(p), 'nothing scrolls sideways');
    await rv.getByRole('button', { name: lang === 'fr' ? 'Suivant' : 'Next' }).click(); await p.waitForTimeout(200);
    pass(await p.getByTestId('read-rows').locator('li').count() === 2, 'page two holds the last two rows');
    await p.getByTestId('read-confirm').click(); await p.waitForTimeout(1500);
    pass(p._uploads.length === 1, 'one upload after Looks right');
    pass(/Paracetamol 500mg/.test(p._uploads[0] || '') && /99/.test(p._uploads[0] || '') && !/%PDF/.test(p._uploads[0] || ''), 'the corrected rows go up, not the picture again');
    pass(p._errors.length === 0, 'no page errors ' + p._errors.join('|'));
    await ctx.close();
  }

  await browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 1 : 0);
})();
