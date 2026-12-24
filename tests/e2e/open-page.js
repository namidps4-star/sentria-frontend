// Opens a page by its name on screen. Some pages share one sidebar row and show as tabs above the page
// (lib/nav-groups.ts): for those the row is clicked, then the tab. `label` is a string (exact) or a RegExp.
const GROUPS = {
  orders: ['Orders', 'Commandes', 'What to order', 'À commander', 'Receiving check', 'Réception', 'Stock count', 'Inventaire', 'Wholesalers', 'Grossistes'],
  settings: ['General', 'Général', 'Profile', 'Profil', 'Subscription', 'Abonnement'],
};
const ROWS = ['Orders', 'Commandes'];
const exact = (label) => (label instanceof RegExp ? label : new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));

async function openPage(p, label) {
  const re = exact(label);
  const group = Object.keys(GROUPS).find((g) => GROUPS[g].some((name) => !ROWS.includes(name) && re.test(name)));
  if (!group) return p.locator('aside nav button').filter({ hasText: re }).locator('visible=true').first().click();
  await p.locator(`aside nav [data-nav="${group}"]`).locator('visible=true').first().click();
  await p.waitForTimeout(150);
  return tab(p, re).click();
}

/** The tab with this name, above the page. The receiving tab can carry a count after its name. */
const tab = (p, label) => p.getByTestId('view-tabs').getByRole('button').filter({ hasText: new RegExp(exact(label).source.replace(/\$$/, '\\d*$')) }).first();

/** Every page: the sidebar rows, and the tabs behind them. `before` opens the menu on a phone. */
async function everyPage(p, before = async () => {}) {
  const rows = await p.evaluate(() => [...document.querySelectorAll('aside nav [data-nav]')].map((b) => b.dataset.nav));
  const pages = [];
  for (const row of rows) {
    await before();
    await p.locator(`aside nav [data-nav="${row}"]`).click({ force: true });
    await p.waitForTimeout(150);
    const tabs = await p.evaluate(() => [...document.querySelectorAll('[data-testid=view-tabs] [data-tab]')].map((b) => b.dataset.tab));
    pages.push(...(tabs.length ? tabs.map((t) => ({ row, tab: t, name: t })) : [{ row, name: row }]));
  }
  return pages;
}

async function openOne(p, page) {
  await p.locator(`aside nav [data-nav="${page.row}"]`).click({ force: true });
  if (page.tab) { await p.waitForTimeout(150); await p.locator(`[data-testid=view-tabs] [data-tab="${page.tab}"]`).click({ force: true }); }
}

module.exports = { openPage, tab, everyPage, openOne };
