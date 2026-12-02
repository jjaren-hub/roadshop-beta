# EarnKeep V3 beta development log

## December 2, 2026

Beta development started from `3a49f06b90bfe045a62be1d10daae3a6b6742c2a` on `feature/v3-experience`. Production reference inspected read-only at `16156131b61110dc6ff15bcdc7acaec06b3cf27c`. The beta repository's other branch tips were inventoried and preserved.

The public landing page leads to a sandboxed fictional demo and the existing subscription flow. Each of the three example businesses supports ledger entry, financial summaries, profit and loss and reset. The workbook uses the shared Finance engine and keeps records in memory. Its iframe has an opaque origin and its content security policy disables network connections. The December banner uses the supplied artwork. The standard banner remains the default for other months.

Completed businesses now have a configurable four-slot navigation bar and a permanent More entry. Dashboard sizing extends the existing per-business widget order and visibility. New business profiles receive an optional setup guide. The ledger retains its existing expandable transaction editor. Existing reporting engines, customer schemas, payment processing and backup protocols are retained.

## Verification

All 13 original static and calculation suites passed before implementation. The release passed static validation, finance, trucking, diesel/DEF full-to-full, mechanic, insights, planning, retention, reconciliation, quote security, commercial policy, offline vault and V2 tests. The service worker redirect, cache update and offline navigation suite passed. Five authenticated Chromium business scenarios passed with fictional provider responses, including finance corrections, invoices, leases, maintenance escrow, backup/restore, Google-style PKCE and installed-app offline cache behavior. Subscription QA passed 211 assertions. The separate fuel-economy browser suite passed.

V3 browser checks exercised each fictional business at widths 360, 768 and 1280, editing and resetting sample transactions, opaque-origin storage denial, absence of external requests, horizontal overflow and November/December/January banner boundaries. Authenticated tests exercised shortcut configuration, persistence after navigation, dashboard width persistence, layout reset and onboarding pause and dismissal. Existing offline coverage checked 320, 390 and 1280 pixels. Axe reported zero WCAG 2 A/AA and 2.1 AA violations in the tested mobile landing page and demo workbook. Local Chromium load events were 43 ms and 65 ms respectively. These timings are local measurements.

## Screenshots

[Desktop landing](v3/landing-desktop.webp) · [Mobile landing](v3/landing-mobile.webp) · [Public demo](../demo-preview.webp) · [Dashboard](v3/dashboard.webp) · [Setup guide](v3/guide.webp) · [Customization](v3/customization.webp) · [More](v3/more.webp)

## Deployment and limitations

Prepared for publication to GitHub Pages from beta main only. Published verification is tracked separately below when available. Provider workflows use fictional responses. Physical iOS and Android installs, live Google account consent, and real payment collection were outside the executed tests. No campaign-specific offer is promised without billing eligibility.

## Published beta

Implementation commit `6adc9e607278d615314499e456a0e7108198f385` merged through [beta PR 27](https://github.com/jjaren-hub/roadshop-beta/pull/27) as `491a26f1740e976f7198b61511a2a04b4c299e66`. [GitHub Pages deployment](https://github.com/jjaren-hub/roadshop-beta/actions/runs/46924317260) succeeded. All 88 checked published assets matched the release bytes. The [beta quality gate](https://github.com/jjaren-hub/roadshop-beta/actions/runs/46924328125) passed, including all authenticated fictional workspaces, public demo and subscription checks against the deployed beta. Independent remote Chromium checks also passed demo isolation, reset and fuel-economy edits and deletion. Two initial independent remote runs timed out during authenticated navigation and subscription recovery. The GitHub-hosted tests for both passed against this same deployment. Production received no release writes.

## Modified files

- `.github/V3_PROGRESS.md`
- `.github/qa/browser-auth-first.mjs`
- `.github/qa/subscription-browser.mjs`
- `.github/qa/v3-browser.mjs`
- `.github/v3/customization.webp`
- `.github/v3/dashboard.webp`
- `.github/v3/guide.webp`
- `.github/v3/landing-desktop.webp`
- `.github/v3/landing-mobile.webp`
- `.github/v3/more.webp`
- `.github/workflows/prelaunch-qa.yml`
- `account.html`
- `admin.html`
- `backup.html`
- `billing.html`
- `cards.js`
- `cloud/bootstrap.js`
- `demo-preview.webp`
- `demo-workbook.html`
- `demo.css`
- `demo.html`
- `demo.js`
- `finance.html`
- `holiday.webp`
- `index.html`
- `insights.html`
- `landing.css`
- `ledger.html`
- `mechanic.html`
- `navigation.js`
- `offline.html`
- `privacy.html`
- `quotes.html`
- `reports.html`
- `seasonal.js`
- `style.css`
- `subscribe.html`
- `subscription-preview.html`
- `support.html`
- `sw.js`
- `tax-planning.html`
- `terms.html`
- `trucking.html`
- `user-guide.html`
- `workspace.html`
- `workspace.js`
