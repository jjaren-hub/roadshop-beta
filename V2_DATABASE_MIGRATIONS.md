# EarnKeep V2 Database Migrations

No migrations applied at baseline. Browser-only ledger needs no Postgres index.

Applied to rwwaejqsgtrmpzwcrfpb only, in order.

1. earnkeep_v2_beta_campaigns combines .github/v2/campaigns.sql and reserve.sql.
2. earnkeep_v2_beta_campaign_discounts applies .github/v2/discounts.sql.

Commercial Edge Function went from v7 to v8 then v9, with JWT verification enabled. Webhook code is unchanged. Conversion tracking listens for verified billing snapshots. Source in .github/v2/commercial. No beta secret was created or replaced. Existing secret names used by billing are referenced in shared.ts.
3. earnkeep_v2_beta_campaign_edit applies .github/v2/campaign-edit.sql. Campaign IDs and codes stay stable. Edited terms apply prospectively.
4. earnkeep_v2_beta_signup_attribution applies .github/v2/signup-attribution.sql. Google signups use a one-use request tied to the pre-registration server time. Email signups bind at confirmation.

Rollback on beta only: disable new campaign calls with .github/v2/disable-campaigns.sql, restore the previous reservation function using rollback-reserve.sql, and ensure outstanding promotional reservations are expired before restoring commercial v7. Do not reset trial_used, existing Stripe subscription schedules, or campaign history. Apply rollback-commercial.patch with patch -p1 in a temporary copy of .github/v2/commercial, then deploy roadshop-commercial/index.ts and shared.ts with JWT verification enabled. Already issued Checkout Sessions can remain usable until expiry. Expire only isolated or specifically identified promotional Sessions when required. Revert the beta frontend release through a new commit and advance the service-worker cache version. Verify the seven-day standard reservation and hosted assets after rollback.

The v7 rollback patch restores both Edge source files byte-for-byte when applied to the v9 source. V2 added four private tables and a lookup index for campaign analytics. The beta subscription model still uses the existing JSON workspace tables for legacy compatibility. The active ledger is local and required no extra remote table or index.

5. earnkeep_v2_beta_campaign_revenue applies .github/v2/campaign-revenue.sql. Only the service role may call the payer lookup, and the lookup rechecks the administrative actor. Commercial v12 reconciles invoices on demand and returns only a total or an unavailable result. A temporary, fixture-pinned test-clock route served only during the paid-conversion QA and was removed before v12. The rollback patch targets the final billing source. Revoke execute on public.v2_campaign_payers(uuid,uuid) from service_role when disabling the V2 backend.
