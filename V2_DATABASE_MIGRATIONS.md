# EarnKeep V2 Database Migrations

No migrations applied at baseline. Browser-only ledger needs no Postgres index.

Applied to rwwaejqsgtrmpzwcrfpb only, in order.

1. earnkeep_v2_beta_campaigns combines .github/v2/campaigns.sql and reserve.sql.
2. earnkeep_v2_beta_campaign_discounts applies .github/v2/discounts.sql.

Commercial Edge Function went from v7 to v8 then v9, with JWT verification enabled. Webhook code is unchanged. Conversion tracking listens for verified billing snapshots. Source in .github/v2/commercial. No beta secret was created or replaced. Existing secret names used by billing are referenced in shared.ts.
