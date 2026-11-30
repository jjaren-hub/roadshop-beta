# EarnKeep V2 Owner Actions

Google Web OAuth JSON confirmed. Export lists no origins or redirect URIs. Google Cloud console configuration and actual account consent require verification.

In the Google Cloud project that owns the supplied Web client, verify Google Drive API is enabled. Set the authorized JavaScript origin to https://jjaren-hub.github.io (an origin has no repository path). This Drive integration uses the Google Identity Services token popup. No Drive redirect URI or Supabase secret is required. EarnKeep account sign-in uses its existing separate callback.

For an External OAuth app in Testing, add the intended Google QA account to the test audience. In beta Backup & Recovery enable sign-in, connect Drive, upload fictional records, list the verified file and restore it on a second browser signed in to the same EarnKeep account. Disconnect and verify revocation. Google Cloud Console was unavailable from the work browser. Check audience, branding and publication status in the console before public rollout. drive.file is Google's non-sensitive per-file scope. No credential file needs to be sent again.

Confirmed on the published beta with an authenticated test account: Google's popup returned HTTP-style error 401 invalid_client and the message "no registered origin". Google Identity Services loaded successfully. Add https://jjaren-hub.github.io to Authorized JavaScript origins of this exact client, save, and allow the change to propagate. A new credential file is unnecessary.
