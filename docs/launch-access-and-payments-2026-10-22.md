# Access, consent, and payment implementation — October 22, 2026

This update covers the four recommended first-pass priorities: ban enforcement, appointment audience enforcement, staff consent review, and payment verification. It does not implement the remaining commerce, notification, scheduling, rewards, or tattoo-history backlog.

## Implemented locally

- Active bans deny Firestore/Storage access and authenticated callable functions. Self-account reads remain available for the suspension notice. Expired temporary bans regain access without a scheduled unban job.
- Account creation/update allowlists prevent client changes to ban fields, existing-client eligibility, roles, and Stripe customer identifiers.
- Appointment/announcement audiences are enforced in Firestore and matched by frontend queries. Clients can claim only eligible openings and cannot edit prices, payment state, audience, or schedule through claims/cancellations. Clients cannot fabricate new appointment documents.
- Admins can explicitly mark existing clients. Tattoo completion grants that status inside the existing completion transaction. A preview-first Admin migration handles historical completed appointments and absent audience fields.
- Appointment staff review exposes consent history and authenticated ID/PDF retrieval. A staff-signed review is written by a callable function, separately from the immutable client consent. Reviews cannot be overwritten through the UI, client SDK, or repeated callable requests.
- Stripe Checkout quantities must be whole numbers in the supported range.
- Webhooks handle asynchronous success/failure and expiration across merchandise, appointment payments, and party contributions. Settled/fulfilled/refunded records cannot be downgraded by late completion/expiry events. Events for older unpaid Checkout sessions cannot overwrite newer attempts.
- Webhook record changes and event receipts commit atomically in one transaction, making concurrent retries idempotent.
- Subscription synchronization reads current Stripe state and recognizes current invoice `parent.subscription_details.subscription` fields, with the legacy field as a fallback. Invoice payment recovery is handled as well as failure.

## Verification and boundaries

Verification passed: all 32 Firebase emulator tests, all 10 backend regression tests, lint, typecheck, and production build. The emulator suite covers actual Firestore and Storage rules. Backend regression tests exercise actual callable/webhook handlers with isolated transport and real Stripe signature verification. The build retains the previously observed large-bundle warning. The new consent UI has not been exercised in an authenticated browser against deployed services.

A read-only Firebase function listing confirmed the existing payment functions, `finalizeConsent`, and the expected Stripe secret bindings in project `the-ninth-tide-app`. `reviewConsent` is new local code and needs deployment. A Stripe account inspection could not proceed because Firebase Secret Manager denied access to `STRIPE_SECRET_KEY`. Secret values were neither printed nor written to artifacts.

Deployment presence is not proof of webhook registration/delivery or successful Checkout. After secret access is available, run the read-only readiness script, then use a Stripe sandbox/test environment to exercise merchandise Checkout, appointment payment, party contribution, personal/gift membership, portal changes, renewal failure/recovery, cancellation, and webhook replay. Confirm both Stripe outcomes and the corresponding Firestore state. Never use a live charge as a substitute for a test payment.

Authenticated Storage rules cannot revoke previously distributed Firebase token download URLs. This update does not rotate those URLs; private consent files already use authenticated blob retrieval. Revoking old shared URLs requires a separate storage-token migration.

## Release sequence

1. Preview and inspect `backfill-access.cjs` using trusted Admin credentials. Apply it to normalize missing audiences and historical existing-client eligibility. Explicit values are preserved; staff must correct unknown audience values.
2. Deploy the appointment status/audience index and wait until ready.
3. Deploy updated Functions, including `reviewConsent` and `stripeWebhook`.
4. Coordinate the frontend and Firestore/Storage rules release. The previous frontend query is too broad for the new audience rules.
5. Ensure the Stripe endpoint subscribes to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`, and `invoice.paid` (plus any other subscription changes in use).
6. Test sign-in/onboarding, suspended and expired-ban accounts, all three audience groups, consent attachment retrieval/review, tattoo completion, and test-mode payment/webhook state changes against the deployed version.

## Release progress

The authorized production backfill was previewed and applied using the existing Firebase CLI login in memory (`--firebase-login`); both runs found zero updates. No credential file was created. Firestore and Storage rules were deployed successfully. The appointment status/audience index is confirmed `READY`.

The frontend was published successfully at https://drowned-god-studio.sknight10510.chatgpt.site with its existing owner-private audience preserved. Release source commit: `c9b83e8addba1a60d1b2da45dab10aa93b22fa46`. Deployment: `appgdep_6adae2c8ece881919e061091ee119c40`. The original local application checkout and its uncommitted work were preserved; the Sites source helper used a separate release checkout.

Functions deployment was attempted both for the complete backend and for only the non-payment functions. Both were rejected at the project's Secret Manager check because Google Cloud billing is disabled. The Cloud Billing API independently confirmed `billingEnabled: false`. The earlier secret-access failure was therefore a billing prerequisite, not a confirmed missing IAM role. `reviewConsent` and all other local function changes remain undeployed until billing is restored and deployment can finish.

Stripe verification, webhook configuration changes, and charges are deferred to the user-assisted verification session.

The remaining prerequisite at that point was to restore billing for Firebase project `the-ninth-tide-app` and deploy Functions. This blocker was resolved on November 18, as recorded below.

## Billing restoration and backend release — November 18, 2026

The Cloud Billing API confirmed that `My Billing Account` (`016349-DFE96A-E73690`) is open and that `the-ninth-tide-app` has billing enabled through that account.

All 10 backend regression tests passed before deployment. `npx firebase deploy --only functions --project the-ninth-tide-app --non-interactive` then completed successfully: `reviewConsent` was created and the other 13 functions were updated, including callable-function ban enforcement and payment webhook fixes. A subsequent Cloud Functions API check confirmed all 14 functions are `ACTIVE`.

Read-only authorization smoke checks against the deployed `reviewConsent`, `finalizeConsent`, and `setClientBan` functions returned HTTP 401 / `UNAUTHENTICATED`, as expected. No consent record or ban was created or changed by these checks. A complete staff review against an authenticated client consent has not yet been exercised.

Stripe account-key matching, webhook configuration, and end-to-end payment verification remain deferred to the joint verification session. No Stripe API call, Checkout session, or charge was created during this billing-restoration/backend-release step.
