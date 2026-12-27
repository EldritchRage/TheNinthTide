# The Ninth Tide

The Ninth Tide is Drowned God Studio's responsive client and studio portal. The frontend uses React, Vite, Firebase Authentication, Cloud Firestore, and Firebase Storage.

## Local setup

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and enter the Firebase web-app configuration values.
4. In Firebase Authentication, enable Email/Password and optionally Google sign-in.
5. Deploy `firestore.rules` and `storage.rules` before using production data.
6. Run `npm run dev`.

Firebase CLI deployment:

```bash
npx firebase-tools login
npx firebase-tools use <project-id>
npx firebase-tools deploy --only firestore,storage
```

## Security and roles

All users use the same authentication flow. The application reads authorization from `users/{uid}.role`, whose supported values are `client`, `artist`, and `admin`. New accounts always receive `client`; only an admin should promote roles using a trusted server environment or the Firebase console.

UI guards improve navigation, but `firestore.rules` and `storage.rules` are the authorization boundary. User-owned documents carry an immutable `ownerId`. Never place Firebase Admin credentials or other secrets in a `VITE_` variable.

## Architecture

The admin-only [Studio workflow beta](docs/studio-workflow-beta.md) provides native text intake, inquiry/quote/preparation tracking, client design approvals in Messages, conflict-checked manual scheduling, Android calendar busy-time import, and inventory/offer review. AI and automatic external inbox monitoring are paused under the owner's $0 AI budget. Scheduling mutations now require the workflow callables; deploy the coordinated Functions/rules/frontend update together.

Brand icon artwork is retained unchanged in `assets/branding/app-icon-source.png`. On Windows, `./scripts/build-brand-icons.ps1` regenerates web and Android launcher sizes with portrait-preserving padding. Android adaptive/maskable icons use additional safe-area padding. The small in-app studio mark and notification icon use a gold/monochrome trident respectively.

The studio messaging inbox opens one client conversation at a time. Admin-only new-account alerts support an in-app inbox and opt-in Android push; see [mobile messaging and account alerts](docs/mobile-inbox-and-account-alerts.md) for setup, deployment, and verification.

Android development uses Capacitor and a separate local bundle. See [Android setup and launch gates](docs/android-launch.md). Run `npm run android:sync`, then `npm run android:open`. The mobile website remains the iPhone distribution path.

- `src/components`: reusable UI and route guards
- `src/pages`: route-level features
- `src/services`: authentication, Firestore, and Storage access
- `src/lib/firebase.js`: Firebase SDK initialization
- `firestore.rules`: document authorization
- `storage.rules`: upload authorization and file constraints

The current Firestore repository intentionally preserves the old screen-facing CRUD interface during migration. New features should use domain-specific service functions rather than adding more generic entity behavior.

## Data migration

The repository contains no Base44 production dataset or credentials. Export existing Base44 records and files, transform entity names to the Firebase collections declared in `src/services/dataService.js`, assign every private record an `ownerId`, validate the result in a Firebase emulator project, and only then import it into production. Keep Base44 available read-only until record counts and file checksums have been reconciled.

## Checks

```bash
npm run lint
npm run typecheck
npm run build
npm run test:rules
npm --prefix functions test
node --test tests/payment-totals.test.mjs
node --test tests/record-visibility.test.mjs
```

## Access controls and staff consent review

Firestore, Storage, and authenticated callable functions deny active temporary and permanent bans. Suspended users may read their own account document to display their suspension notice. Temporary bans expire automatically by server time. Clients cannot change their role, ban, existing-client status, or Stripe customer identifier.

Appointment openings and announcements require an explicit `audience`: `everyone`, `members_only`, or `existing_clients`. Membership access requires an active membership. Existing-client access uses the studio-managed `users/{uid}.existingClient` flag: admins can mark returning clients in Clients, and completing a tattoo marks the client automatically. Creating a profile does not grant this status. Client claims cannot modify the opening’s audience, schedule, price, or payment fields.

In Admin → Appointments, **Review Consent** opens the appointment’s consent history, private ID, and signed PDF. Staff can confirm identity and age and sign a separate, immutable `consentReviews/{consentId}` record. The original client consent remains unchanged. This requires deploying the `reviewConsent` callable function.

Older openings/announcements without an audience are intentionally hidden from clients until normalized. Before enabling the new rules, use trusted Firebase Admin credentials to preview the migration:

```bash
node functions/scripts/backfill-access.cjs --project=the-ninth-tide-app
```

Inspect the preview, then repeat with `--apply`. This assigns `everyone` only where audience is absent and marks accounts with completed appointments as existing clients only where the flag is absent. Explicit flags and unknown audience values are preserved. Unknown audiences remain restricted for staff correction. The script requires Application Default Credentials or an approved Firebase Admin credential; alternatively pass `--firebase-login` to use the existing Firebase CLI account in memory. Do not store credentials in the repository.

Deploy the appointment index and wait for it to become ready. Deploy Functions, then coordinate the frontend and rule releases: the old frontend’s unrestricted availability query is rejected by the new rules. Firebase Functions, Firestore rules/indexes, and Storage rules deploy through the existing Firebase CLI workflow. The frontend uses the existing publishing workflow.

## Payment verification

Private beta preparation and remaining invitation gates are tracked in [the beta readiness notes](docs/beta-launch-readiness-2026-11-18.md). `VITE_PRIVATE_BETA=true` shows the sample-data notice; `VITE_PAYMENT_MODE=test` adds the test-payment label. These build-time labels do not change Stripe mode. Verify backend credentials before release and update the labels when changing payment mode.

The webhook reconciles partial/full refunds for orders, appointment payments, and party contributions. It reads current successful/pending refunds from Stripe, matches stored PaymentIntent or Checkout Session IDs, and stores refunded amounts and the retained balance. Subscribe the endpoint to `charge.refunded`, `refund.created`, `refund.updated`, and `refund.failed` in addition to payment/subscription events. Pending or failed refunds do not reduce the retained balance. The UI uses retained amounts in commerce and party totals and preserves fulfillment history. Refunded appointment payments cannot be accidentally paid a second time. Membership refund policy and a staff refund-initiation UI are outside this synchronization feature.

The function regression suite uses isolated Firestore/Stripe transports and the real Stripe webhook signature verifier. It covers Checkout pricing/ownership, subscriptions/gifts, party contributions, suspended users, forged signatures, delayed payments, duplicate delivery, stale sessions, and invoice subscription synchronization. These tests do not replace a test-mode Checkout and webhook delivery against deployed services.

A read-only readiness check can inspect Stripe mode, webhook subscriptions, and aggregate recent session/event status without printing keys or customer data:

```bash
node functions/scripts/payment-readiness.cjs --firebase-secret --project=the-ninth-tide-app
```

This requires access to the Firebase-held Stripe secret and Stripe read permissions. It creates no payments. See [the implementation and verification notes](docs/launch-access-and-payments-2026-10-22.md) for the remaining deployment verification.
