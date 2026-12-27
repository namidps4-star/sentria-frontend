# Project map (frontend)

Where things live. Checked against the repo on the date of the last commit to this file. If a line here is wrong, fix the line in the same commit as the code change. Project rules are in `CLAUDE.md`; facts the code does not show are in `gotcha.md`.

## What this repo is
The signed-in SentrIA app and its sign-in screen: Next.js 16 (App Router), React 19, Tailwind v4, Supabase Auth in the browser, pnpm. Deployed on Vercel from `main`. It has no server routes of its own: every data call goes to the backend (`Sentria` repo, FastAPI on Render). The public marketing site is a separate repo (`sentria-landing-page`).

## Directories
- `app/`: Next.js entry only. `layout.tsx` (fonts, metadata, theme script), `manifest.ts` (the web app manifest: "Install SentrIA" in Chrome and Edge; icons in `public/icons/`, no service worker), `page.tsx` (renders `AuthGate`), `t/[token]/page.tsx` (public field-task page, `noindex`), `robots.ts`, `opengraph-image.tsx`, error and loading pages, `globals.css`, `transitions.css`.
- `components/sentria/`: every screen and piece of the app, one file each (dashboard, tracking, calendar, pricing, admin, wholesalers, receiving, robo chat, dialogs). `components/ui/`: Button only.
- `lib/alert-days.ts` + `lib/use-alert-days.ts`: alerts per past day (graph, tile lines, report curves), from `GET /alerts/days`. `lib/chart-series.ts`: the graph's axis, colours, slices and gauges.
- `lib/nav-groups.ts` + `components/sentria/view-tabs.tsx`: pages that share one sidebar row, shown as tabs. `components/sentria/orders-view.tsx` + `order-ready.tsx` + `order-row.tsx` + `order-basket.tsx` + `learning-dial.tsx` + `lib/order-check.ts`: the order check (F-ORDERCHECK). `order-rest.tsx`: what needs no order. `order-places.tsx` + `lib/order-sources.ts`: the list cut by wholesaler, and where each product was found (F-SOURCE). `order-carts.tsx` + `order-cart.tsx` + `order-pack.tsx`: after "Order", one cart for each wholesaler. `order-site-file.tsx` + `lib/order-file.ts`: the order as the file a wholesaler's site takes (F-SITEFILE); `wholesaler-file.tsx` + `lib/order-format.ts`: that file's layout, learnt from the site's example on the Wholesalers tab; `chrome-helper/`: the Chrome extension that puts that file on the wholesaler's site (`to-site.js` any site the person allowed, `to-ubphar.js` U.B.PHAR, `note.js` what both share) (plain JS, not part of the app's build). `addon-offer.tsx` + `lib/addon.ts`: says whether that extension is in this browser and what "Order" does without it, with the button to its page in the Chrome Web Store once `NEXT_PUBLIC_ADDON_URL` is set (F-ADDON); `app/addon/page.tsx` + `lib/addon-page.ts`: its public privacy page; `scripts/pack-addon.mjs`: the file for the store; `docs/chrome-store.md`: the store's form, filled in. `cart-parts.tsx`: the look the pages of Orders share (large title, square buttons, product rows, figures on the right). `wholesaler-links-view.tsx` + `wholesaler-card.tsx` + `lib/wholesaler-finds.ts`: the Wholesalers tab. `buyback-example-view.tsx` (opens that tab) + `buyback-wholesaler.tsx`, `buyback-pharmacy.tsx` + `lib/buyback-example.ts`: "buy back and resell", a made-up example on a test link, in the wholesaler department only (F-BUYBACK). The dashboard (`dashboard-view.tsx`) draws its blocks from `recommendations-panel.tsx` + `top5-parts.tsx` (Top 5), `charts.tsx`, `stock-bars.tsx`, `alerts-filters.tsx` + `alerts-table.tsx` + `alert-detail.tsx`; `alert-parts.tsx` holds what they share (the pack or icon, the risk and confidence meters, the part's title), `lib/recommendation-words.ts` the words. `receiving-view.tsx` (state) + `receiving-page.tsx` + `receiving-list.tsx`, `receiving-grid.tsx`, `receiving-focus.tsx`: the receiving check.
- `components/sentria/inventory-view.tsx`: the pharmacy's stock count with a radio reader (PH-RFID). `tag-link.tsx` and `tag-pile.tsx` put labels on boxes, `tag-count.tsx` reads the shelves, `tag-result.tsx` shows the wrong lines, `tag-reader-box.tsx` + `lib/tag-reader.ts` hear the reader, `lib/rfid.ts` calls the API.
- `components/sentria/software-fix.tsx` + `lib/software-link.ts`: the button from a wrong stock figure (alert detail, full recommendation, Tracking, stock count) to the pharmacy's own software (PH-FIX).
- `lib/`: logic with no screen: API calls (`api.ts`, `crm.ts`, `answer.ts`), plans and entitlements, locale and i18n (`lib/i18n/fr.ts`, `en.ts`), value and cost helpers, upload, analytics, error tracking, Supabase client.
- Connecting a site's own software (F-CONNECT): `lib/connections.ts` (API calls, states, plain-words problems), `components/sentria/connect-panel.tsx` (tabs Email, API, Connector; secret shown once; the Connector tab links the Windows program, `CONNECTOR_DOWNLOAD_URL` in `lib/connections.ts`, the latest release of the public repo `namidps4-star/sentria-connector`), `connector-blocked.tsx` ("Windows blocks it?" under that link; remove its Smart App Control part once the program is signed), `connection-list.tsx` (rows, schedule, Download now, remove), `connect-columns.tsx` (Check the columns for a held connection), and `read-review.tsx` (Check what was read, for a PDF or photo). Opened from the site page in `sites-view.tsx`. Backend: `/connections*`, `/feed`.
- "Get new list" (F-CONNECT): `lib/live-list.ts` (what the pharmacy computer is doing, from the server's times) and `components/sentria/stock-list-strip.tsx`, first on the pharmacy dashboard. Only where a Connector is paired.
- Count these 5 (F-COUNT5): `lib/stock-counts.ts` and `components/sentria/stock-count-card.tsx`, on the pharmacy dashboard. Hidden until the backend's migration 036 is run.
- `tests/unit/`: vitest. `tests/e2e/`: Playwright suites in their own package (`run-all.js`, `auth-mock.js`, `fakeapi.js`). `tests/smoke/`: post-deploy check. `tests/check_secret_scan.py`: tests the secret scanner.
- `scripts/`: icon builders (`build-*.mjs`), `check_secrets.py`, `check-i18n.mjs`, `validate-palette.mjs`, smoke scripts, `verify.sh`.
- `supabase/`: `001_accounts.sql` (accounts table and its row-level security) and the sign-up and reset email templates. Run by hand in the Supabase SQL editor.
- `docs/`: founder-facing notes (`rollback.md`, `status-page-plan.md`, `google-search-console.md`, `legal-audit.md`, setup notes).
- `public/`: images and icons. `test-data/`: sample CSVs for the upload tests.
- `.github/workflows/`: `ci.yml`, `e2e.yml`, `secret-scan.yml`, `security.yml`, `smoke.yml`. `.githooks/pre-commit`: secret scan.

## Entry points
- `app/page.tsx` renders `components/sentria/auth-gate.tsx`, which shows the sign-in screen or `app-shell.tsx` and the views.
- `app/t/[token]/page.tsx` renders `field-task-page.tsx`: public, sends no account, the token is the only credential.
- `app/practice/[[...page]]/page.tsx` renders `practice-site.tsx` (`lib/practice.ts` reads its file): a made-up wholesaler's site for the example order, on test links only (F-PRACTICE).
- `app/scan/page.tsx` renders `scan-page.tsx` (the phone's page for a delivery): public, sends no account, the key after the `#` is the only credential, the only page where the camera is allowed. The computer's side is `scan-desk.tsx` in the receiving check, and `scanned-list.tsx` lists every scanned line above the board; a barcode with no name yet is named in `scan-name.tsx` (a photo of the front, one tap); shared code in `lib/scan.ts`, `lib/gs1.ts`, `lib/box-camera.ts`, `lib/box-watch.ts`.

## Data flow
- All backend calls go through `apiFetch` in `lib/api.ts`, which adds the Supabase token. `API_BASE` defaults to the Render URL; `NEXT_PUBLIC_API_URL` overrides it. Never hardcode a backend URL elsewhere.
- Several routes answer HTTP 200 with an error code. Read them through `lib/crm.ts` and `readList` in `lib/answer.ts`.
- Some settings are kept in the browser (localStorage), and the keys in `ACCOUNT_KEYS` (`lib/account.ts`) are synced to the account.

## Auth and permissions
- Supabase Auth, client in `lib/supabase.ts` (anon key, public by design). What it may read is set by the row-level security in `supabase/001_accounts.sql`.
- Plan, trial and admin flags in localStorage only drive the UI. The server enforces plan, admin and limits. A client check is never security.
- Admin screens sit behind `admin-guard.tsx`; the real check is on the backend.

## External integrations
- Backend API on Render. Supabase Auth. Vercel (hosting, analytics script in production).
- Stripe (`lib/stripe-js.ts`, `lib/billing.ts`, `pay-dialog.tsx`) and M-PESA, both through the backend.
- Error tracking (`lib/error-tracking.ts`, Sentry browser) and product analytics (`lib/analytics.ts`), off until a key is set.

## Critical business logic
- Plan numbers and capabilities come from the backend `GET /plans` (`lib/plans.ts`, `lib/entitlements.ts`). Never write a plan number in a component.
- Money: `lib/value-at-risk.ts` (`valueAtRisk`, `lossPerHour`). Only a `value` with a `currency` is money.
- Language: every string is French and English through `tx(fr, en)` or `localized()`.

## Restricted: do not edit by hand
- `lib/icons.tsx`, `lib/icon-data.ts` (generated by `scripts/build-icons.mjs`). `lib/alert-icon-data.ts` and `lib/site-icon-data.ts` also look generated by `scripts/build-alert-icons.mjs` and `build-site-icons.mjs`; read the script before touching them.
- `pnpm-lock.yaml` and `package-lock.json`: change only through the tools, and keep both in step.
- `next.config.mjs` security headers, `.githooks/`, `.github/workflows/`, `supabase/*.sql`: ask before changing.
  - `next.config.mjs` sends a `Content-Security-Policy-Report-Only` header (added 2026-12-02, founder approved). It blocks nothing. `tests/e2e/emptyscreens.js` opens every screen as a new account and fails on any violation; move to an enforcing header only after that stays clean with PostHog, Sentry and Stripe keys set in a real environment.
- Deploy settings (Vercel), production data and secrets: never from a coding session.
- Third-party skill folders under `.claude/skills/` stay out of commits.

## Not verified in this pass
- The contents of `e2e.yml` and `smoke.yml` beyond their triggers.
- Whether every file under `components/sentria/` is still used.

## Checks
Run `scripts/verify.sh` before reporting any task done. `ci.yml` runs the same script, so CI and a local run cannot drift. It does not run `tests/e2e` (that is `e2e.yml`), `check-i18n.mjs` or `validate-palette.mjs`.
