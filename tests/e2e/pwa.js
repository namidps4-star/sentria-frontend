// Install SentrIA (PWA): the web app manifest is public and complete, its icons load at the sizes they claim,
// the page links it, and Chrome reports no reason the app cannot be installed.
const { chromium } = require('playwright');
const { LAUNCH, APP_URL } = require('./env');
let fails = 0;
const pass = (ok, l) => { fails += !ok; console.log(`   ${ok ? 'PASS' : 'FAIL'} ${l}`); };
const size = buf => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) });

(async () => {
  console.log('== the manifest');
  const res = await fetch(APP_URL + '/manifest.webmanifest');
  const m = await res.json().catch(() => ({}));
  pass(res.status === 200, 'served without signing in');
  pass(m.name === 'SentrIA' && m.short_name === 'SentrIA', 'named SentrIA');
  pass(m.display === 'standalone' && m.start_url === '/' && m.scope === '/', 'opens in its own window at the app root');
  pass(/^#[0-9a-f]{6}$/i.test(m.background_color) && /^#[0-9a-f]{6}$/i.test(m.theme_color), 'has a start-screen and a title-bar colour');
  const icons = m.icons || [];
  pass(['192x192', '512x512'].every(s => icons.some(i => i.sizes === s && i.purpose === 'any')), '192 and 512 icons');
  pass(icons.some(i => i.purpose === 'maskable' && i.sizes === '512x512'), 'a maskable icon for Android');

  console.log('== the icons');
  for (const i of icons) {
    const r = await fetch(APP_URL + i.src);
    const buf = Buffer.from(await r.arrayBuffer());
    const [w, h] = i.sizes.split('x').map(Number);
    const got = r.status === 200 ? size(buf) : {};
    pass(r.status === 200 && r.headers.get('content-type') === 'image/png' && got.w === w && got.h === h, `${i.src} is a ${i.sizes} PNG`);
  }

  console.log('== the page and Chrome');
  const browser = await chromium.launch(LAUNCH);
  const p = await browser.newPage();
  await p.goto(APP_URL, { waitUntil: 'networkidle' });
  pass(await p.locator('link[rel="manifest"]').count() === 1, 'the page links the manifest');
  const cdp = await p.context().newCDPSession(p);
  // The test browser is always a private window; Chrome lists that, and only that, as a reason not to install.
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  const real = installabilityErrors.filter(e => e.errorId !== 'in-incognito');
  pass(real.length === 0, 'Chrome sees no installability error' + (real.length ? ': ' + real.map(e => e.errorId).join(', ') : ''));
  await browser.close();

  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 1 : 0);
})();
