# EarnKeep V2 beta release readiness

## Decision

All three features are deployed to beta. The approved sales markets are all customer countries and territories where Stripe Managed Payments covers indirect tax on EarnKeep digital subscriptions sold by its US business, subject to Stripe’s published exceptions. [Stripe coverage list](https://docs.stripe.com/payments/managed-payments/tax-compliance#cross-border-sales) Production deployment requires separate approval. The Drive tests used the support Google account and fictional books. All Stripe transactions used Sandbox.

| Feature | Verified evidence | Qualification |
| --- | --- | --- |
| Drive backup and restore | Real Google consent for drive.file, two independent file uploads with whole-file readback and checksum verification, file list, confirmed restore of an older version and disconnect | Restored in the same browser and checked from a separately reloaded ledger tab. A second physical phone was not used. |
| Advanced ledger | 100,000-row fixture, signed reversals, date boundaries, classifications, totals, filtered and complete CSV, pagination and browser regression | Totals include each complete transaction that matches, including all split lines. Filtering preserves records. |
| Campaigns | Admin-only dashboard and RPCs, editable campaigns, QR/link/code, two simultaneous registrations for one slot, eligible extended trial, server-selected coupon, Managed Payments and real webhook attribution | Visits are approximate. Revenue reconciliation excludes tax and uses retained Sandbox payments before provider fees. It returns unavailable for ambiguous adjustments, partial payment or oversized reconciliations. |
| Billing isolation | Hosted Checkout showed 14 days free and $4.99 monthly. The isolated clock subscription went from trialing to active. The first positive invoice collected $5.41 in Sandbox, including $0.42 tax. A separate provider read confirmed a coupon on a Sandbox Managed Payments Checkout Session. | The US checkout passed. Covered international checkout and rejection outside Stripe’s coverage remain unverified. No production service was targeted. |

The V1/V2 test matrix passed 15 local suites, including 193 subscription/recovery browser assertions and 19 dedicated V2 core assertions. The published beta quality gate passed on final application commit 306bbddb (run 46522167018). Pages run 46522164834 succeeded, all 80 public asset hashes matched, and the deployed administrator dashboard reconciled the campaign to $4.99 before fees and excluding tax. See V2_QA_RESULTS.md for release evidence and qualifications.

No fixed recurring costs were added. Backups use the customer's Google storage. Admin-initiated invoice reconciliation uses existing Stripe and Supabase services. Larger usage may consume existing quotas.

Production requires owner approval. Review the production schema and billing implementation independently, verify checkout in a covered international market, rejection outside the coverage list, and Google publication, preserve existing subscriptions, and repeat acceptance using the intended production OAuth configuration. The beta commercial code hard-pins Sandbox. Beta migration and rollback instructions are in V2_DATABASE_MIGRATIONS.md.

## Quick-backup follow-up
The conditional sidebar shortcut change is separately tracked in V2_QA_RESULTS.md. Existing feature acceptance evidence does not constitute a pass for the new shortcut. Real-device local-folder permission and Google provider shortcut checks remain required before production approval.
