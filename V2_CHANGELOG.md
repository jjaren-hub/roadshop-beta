# EarnKeep V2 Changelog

V2 development baseline established on 2026-11-30.

- Optional customer-authorized Drive storage, checksum readback, backup size and timestamp, compatible-file selection and same-account recovery. Verified local recovery is required before matching books can be replaced.
- Universal finance ledger now supports date presets, signed amount bounds, category, classification, transaction search, four sort fields, whole-transaction filtered totals, filtered and complete CSV, and 50-row pages.
- Beta administration supports campaign creation, editing and activation, campaign registration links, locally generated downloadable QR codes, finite redemptions, eligible 7–30 day promotional trials or an existing Sandbox coupon with the standard trial, registration and settled-conversion metrics.
- Updated stale test selectors for the existing support email and sidebar. Fixed dashboard return after visiting business settings and preserved the read-only check before restore file inspection.

The admin campaign dashboard can now reconcile attributable pre-tax subscription revenue against retained provider payments. The released beta was verified with a real Google Drive round trip and a paid Managed Payments Sandbox renewal.

- Added independent Google Drive and local-folder sidebar backup shortcuts. Google authorization is session-only and may require reconnection. Passwords are not retained. Both shortcuts delegate to existing verified backup operations.

- Added TONU to standard trucking income categories and included all trade-specific defaults alongside recorded custom categories in ledger filtering. Corrected duplicate backup module loading on authenticated workspace pages.

- Added an explicit + Add custom category option in the original ledger entry editor, with a named input and automatic reuse of saved categories scoped to the selected business and entry type.
