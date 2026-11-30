# EarnKeep V2 Development Progress

Branch feature/earnkeep-v2 from beta main a569942. Audit complete. Implementation in progress. Previous Section 7 evidence remains on qa/section-7.

Checkpoint after the three implementations. Remote development baseline d6821c8. The beta database and commercial Edge Function v9 are deployed. Source publication and browser QA are in progress. Google Cloud Console returned Site Unavailable.

Implementation checkpoint b6b1fb5. Validated feature head 652db3f. Beta PR 21 merged as 56a9ec5. GitHub Pages reported a successful deployment and all 80 published asset hashes matched the checkout. Post-deploy authenticated browser smoke verified customer sign-in, backup controls, Google SDK loading, and denial of the admin dashboard to an ordinary user. Google returned 401 invalid_client / no registered origin. The first hosted QA run hit a timing race in the navigation test while the sidebar replaced its fallback. The test now waits for the sidebar to be built before choosing the correct entry point.

PR 22 merged as c7c0647. All 80 published assets matched and the hosted beta quality gate succeeded. The owner corrected the Google origin and explicitly authorized the testing warning. Actual Drive recovery passed. A dedicated Sandbox clock advanced the 14-day trial through a paid renewal and the webhook recorded a campaign conversion. The temporary fixture-only clock route was removed; the deployed source was independently compared with the release. Added an administrator-only on-demand revenue reconciliation using retained payments and pre-tax invoice totals.

PR 23 merged as 306bbddb8e54f7ddef13f227d16891ea8436354d and deployed. The beta administrator verified $4.99 reconciled revenue. The four isolated checkout campaign codes were deactivated. Resume with the Canadian billing decision in V2_OWNER_ACTIONS.md.

Owner approved Canada alongside the United States. Updated geographic acceptance criteria in the readiness report and owner actions. No runtime or Stripe settings were changed.

Owner expanded the launch markets to the full Stripe Managed Payments indirect-tax coverage list applicable to EarnKeep. Updated the release criteria and retained prior test history.

Quick-backup implementation on feature/v2-quick-backup. Account-scoped enablement and separate sidebar icons are implemented. Browser and real provider verification remain pending. Production unchanged.

Pre-merge source parsing and 19 simulated quick-backup checks passed. The beta feature branch is ready for hosted regression testing. Google SDK permissions are limited to the same endpoints already used by the backup page and loaded only when Drive enablement is present or explicitly requested.
