# EarnKeep V2 Release Readiness

In development. Beta deployment and provider tests pending. Do not promote to production.

## Beta acceptance

| Feature | Evidence | Open gate |
| --- | --- | --- |
| Google Drive | Web OAuth client, drive.file, in-memory access, verified upload/readback, file list, restore and disconnect implemented. Core and browser fixture tests passed. | Actual consent, upload, download, second-device restoration and revocation using a Google test account. |
| Ledger | Original finance calculation and CSV handling, 50-row pages, combined predicates, 100,000-row core fixture and browser filtered export. | Physical Android verification remains optional device evidence. |
| Campaigns | Admin-checked RPCs, QR, visit analytics, verified registrations, race-tested capacity, server-assigned extended trial and Sandbox coupon session confirmed. | Complete a campaign subscription, settle a positive invoice and verify conversion through the live Sandbox webhook. Verify the US-only blocking rule in Sandbox. |

Existing subscriber schedules and webhook implementation were not modified. All deployment targets were beta. No paid service or plan was purchased. No new fixed recurring cost was introduced. Drive files consume customer Drive storage. Existing infrastructure quotas and usage pricing still apply.

Production recommendation: hold. Separately validate Google audience/origin on a dedicated production web client, confirm US billing enforcement, rerun provider acceptance and reconcile trial and revenue evidence. Review the production schema and commercial function independently; beta source hard-pins sandbox IDs and credentials and must not be copied verbatim into production. Preserve release approval as a separate owner decision. Rollback procedure is in V2_DATABASE_MIGRATIONS.md.

PR 21 is deployed to GitHub Pages from beta main 56a9ec5. Provider-side Managed Payments and app-created coupon selection were independently verified. The real Stripe hosted page showed 14 days free, then $4.99 monthly and $0.00 due today for the extended-trial fixture. The deployed Google popup returned an explicit unregistered-origin error; Drive is blocked at consent.
