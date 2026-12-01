# EarnKeep V2.1 fuel economy hotfix

Owner authorized beta verification and a production-only hotfix. Beta is `jjaren-hub/roadshop-beta` and production is `jjaren-hub/RoadShop`. Production deploys from `main` to EarnKeep through Cloudflare Pages.

## November 30, 2026 checkpoint (Mountain time)

- Starting beta commit `8820addc3b6b5e4ae0a9f28ecf0f6fd0f595d8c2`. Starting production commit `8ad3dd90881150e83045471c3bcd33015174fbaa` serves release manifest `a04cd6be2d336203683c1d265519903eb7c200eb`.
- The old code divided miles since the latest odometer reading by the current receipt gallons. Truck starting mileage and diesel/DEF timing could yield false MPG. Fuel economy now derives intervals from confirmed full fills by truck and fuel type. Date filters include complete intervals by closing date, with earlier baselines and partials included. History retains its actual expenses and unconfirmed status.
- This change uses optional fuel metadata on existing local ledger rows. No schema migration or historical rewrite is required. Production code rollback restores the reviewed starting tree. Preserve customer records and Stripe configuration.
- Local calculation and accounting regressions passed. Test A confirmed 1,200 / 160 = 7.50 MPG. Test B confirmed 900 / 150 = 6.00 MPG. Covered quarter, empty and full starting tanks, separate DEF and diesel, weighted fleet, missing/invalid/duplicate readings, historical purchases, edit/delete/reversal, date boundaries and tax and expense totals.
- Local mobile Chromium confirmed both numerical results in the form and reports, a weighted fleet result of 6.77 MPG, unchanged CSV schema and 11 expenses totaling $2,422.00, and recalculation after edit and delete. The fixture browser context is disposable and blocks production data access. Service-worker and subscription suites passed.
- Supabase production is active and on Pro. The V2 release record cites a physical backup observed on November 28 at 10:42:47 p.m. Central. The current Backups dashboard could not be opened in this session. The hotfix does not use a database migration or write production data.
- Next gates are published beta asset hashes and browser checks, production diff and rollback verification, and verification on the live production site. Update this log with commits and live evidence.

## Published beta checkpoint

- Beta hotfix commit `e7ec23a9dafbc87e1f8288a977455347afa1bd99`. GitHub Pages run [46567029103](https://github.com/jjaren-hub/roadshop-beta/actions/runs/46567029103) passed and all 80 published beta asset hashes matched.
- Beta quality gate [46567030823](https://github.com/jjaren-hub/roadshop-beta/actions/runs/46567030823) is running. Local full browser, subscription, and offline/service-worker regressions completed successfully. Against the exact production base tree, the targeted mobile, service-worker, V2, commercial endpoint, and calculation regressions passed locally as well.
- Production read-only preflight recorded counts and digests of legacy workspaces, app snapshots and billing configuration. Authentication, Stripe, geography, and database code are outside the production diff. Final production verification will compare the same snapshot metrics after deployment.

## Production merge checkpoint

- Published beta quality gate passed, including the browser fuel and subscription suites. The separately run mobile browser fixture against the published beta passed as well.
- Production candidate `8db4f4042e3baa4b54ac34f990eee9cf4d7a4de2` passed [production CI 46567466382](https://github.com/jjaren-hub/RoadShop/actions/runs/46567466382). The diff contains only the fuel logic and UI, documentation, the regression suite, and cache/manifest updates. No schema migration was applied.
- Merged [production PR #11](https://github.com/jjaren-hub/RoadShop/pull/11) as `7c36f1c9d7b4d0d8568fcbe2b78e333134442006`. Confirmed main matches the reviewed tree and the rollback branch points to `8ad3dd90881150e83045471c3bcd33015174fbaa`. Awaiting Cloudflare publication, live mobile fixture and read-only production data comparison.

## Verified on production

- Cloudflare published release manifest `3008f5980fa7da327ed56924a0e25f2d880a5a42` from production merge `7c36f1c9d7b4d0d8568fcbe2b78e333134442006`. All 77 checked public asset hashes matched, including the guide. Security headers and the private-path redirect worked. A fresh browser installed the V2.1 service worker and its cache contained both corrected fuel scripts.
- Live-site mobile Chromium with isolated browser storage and simulated account services confirmed Test A at 7.50 MPG, Test B at 6.00 MPG, fleet diesel at 6.77 MPG, and independent DEF economy. Edit/delete recalculation passed and every other fixture ledger row remained identical. The complete CSV retained its schema, all 11 entries, and all $2,422.00 in fixture expenses. The isolated browser context was closed and sent no production data writes.
- Production read-only before/after checks matched for account, legacy workspace, application-backup, subscription and promotional-access counts and applicable digests. Asset comparison confirmed the auth and commercial code was unchanged. No database migration, data repair, Stripe request, or rollback was needed.
- Hotfix complete. The current physical-backup dashboard remained inaccessible. The previously observed backup and pre-hotfix production rollback reference are recorded above.
