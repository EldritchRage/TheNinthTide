# Private beta launch preparation — November 18, 2026

## Completed in this preparation pass

- Added the hosted `drowned-god-studio.sknight10510.chatgpt.site` domain to Firebase Authentication's authorized domains, preserving the existing list. Verified the saved configuration.
- Settings requests a Firebase password reset email and displays request success/failure. Removed inactive notification toggles; the page explains that email/push notifications are unavailable during beta. Inbox delivery and completion of a password reset still require a real test mailbox.
- Replaced the inaccurate no-third-party-sharing claim with a factual Firebase/Stripe explanation and a studio contact path for data requests. This is not a complete privacy policy.
- Artist accounts can open the studio dashboard. Client administration and commerce tabs remain admin-only. Server authorization remains the security boundary.
- Shared CRUD screens exclude archived and tagged test fixtures. Matching test accounts can still view their active fixtures. Party feeds exclude tagged/archived fixtures. This is presentation filtering, not a confidentiality boundary or data deletion.
- Tagged four additional records whose owners were already explicitly marked as test accounts. No real account classification was inferred from names or email addresses.
- The dashboard checks signed consent for the next approved appointment instead of accepting any consent draft/history.
- Added accessible mobile navigation button names.
- Enabled private-beta/sample-data and Stripe-test-mode labels through local build configuration. These labels do not configure Stripe or enforce test mode. Verify the deployed Stripe key before each release; change the labels when payment mode changes.

## Verification

Lint, type checking, production build, 15 backend tests, four payment/visibility helper tests, and the Firestore/Storage rules suite were run. Browser checks used an isolated example.com test account against the hosted Firebase backend: client login, dashboard, password-reset request success, Settings, 390×844 mobile navigation, artist dashboard access, and absence of admin-only tabs. The temporary account was disabled and its role restored to client afterward. No new payments were needed in this pass.

Screenshots are in `output/beta-settings-2026-11-18.jpg`, `output/beta-settings-mobile-2026-11-18.jpg`, and `output/beta-artist-mobile-2026-11-18.jpg`.

## Gates before inviting friends

1. Choose the initial invitees. Keep the hosted site owner-private until the approved list is available; Firebase registration alone does not grant access through the hosting privacy gate.
2. Run a fresh registration, verification email, Google sign-in, and complete password reset using a real tester-owned mailbox. Domain authorization is configured; those complete journeys are not yet proven.
3. Complete a client-to-staff walkthrough on real iPhone Safari and Android Chrome: onboarding, booking, sample consent/image/PDF, staff review, messaging, uploads, cancellation, and paid/refunded UI. The mobile browser viewport check does not replace real-device testing.
4. Prepare clearly named beta content and a studio contact for bug reports. Tell testers to provide page, action, expected/actual result, device/browser, and screenshot, without private medical or ID data.
5. Select a monthly Firebase budget and alert recipients, then configure alerts. Alerts are not a spending cap. No budget amount was assumed or created in this pass.
6. Review privacy/retention and consent wording before collecting real client identification or health information. Confirm a reproducible data backup/restore procedure before real use.

Existing Stripe test-mode Checkout, webhook, renewal/recovery, and refund results are recorded in the payment verification documents. Actual delayed bank settlement remains unverified; synthetic delayed-event tests are not a substitute. Live payments and broad public access are not part of this beta release.

## Release and rollback

The existing owner-private Sites project is retained. The prior published source was `c1e83953ff0cc4843be88a99303dd97cbc468d89`; preserve its saved deployment as the frontend rollback point. This pass does not change Functions or security rules. Domain authorization and fixture tags are separate Firebase changes and are not reverted by a frontend rollback.
