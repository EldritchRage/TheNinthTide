# Ninth Tide Current-State Audit

**Audit date:** August 19, 2026  
**Scope:** Repository-grounded functional and operational audit. No application code was changed as part of this audit.  
**Primary runtime:** React/Vite frontend, Firebase Authentication, Cloud Firestore, Firebase Storage, Firebase Functions, Stripe Checkout/Billing.  

## Audit method and confidence

This report is based on the current working tree, not just the last Git commit. The working tree contains extensive uncommitted Firebase migration and feature work; `main` points to the original commit and therefore does not by itself represent the current application.

Evidence reviewed:

- All routes and role guards in `src/App.jsx`.
- All client and admin pages under `src/pages`.
- Frontend data, auth, messaging, storage, party, commerce, and Studio Intelligence services under `src/services`.
- Firebase initialization, Functions, Firestore rules, Storage rules, indexes, and emulator tests.
- Legacy schemas under `NinthTide/entities` and the active Firebase implementation.
- Package manifests and environment/configuration files.

Runtime verification performed:

- `npm run lint`: **passed**.
- `npm run typecheck`: **passed**.
- `npm run build`: **passed**, with a large-bundle warning (main bundle about 1.84 MB / 502 KB gzip).
- `npm run test:rules`: **not executed** because `firebase-tools` is not installed locally and no global `firebase` command is available.
- Dependency advisory audit: **not completed** because the npm advisory endpoint was unavailable in this environment.
- Live Firebase Auth, Firestore writes, Storage uploads, Firebase Functions, Stripe Checkout, Stripe Portal, and webhooks: **not exercised**. Their implementation is present, but runtime status depends on deployed configuration and external accounts.

Status terms in this report use the exact categories requested: **FULLY OPERATIONAL**, **PARTIALLY OPERATIONAL**, **STATIC / MOCKED**, **INCOMPLETE**, **PLANNED / NOT IMPLEMENTED**, and **UNKNOWN**.

---

# 1. Executive Summary

Ninth Tide is an authenticated client-management, appointment, messaging, membership, commerce, event, gallery, and studio-operations application for Drowned God Studio. Clients can register, create and edit profiles, request posted appointment openings, exchange database-backed messages with studio staff, upload private tattoo/reference images, sign a digital consent record, view aftercare information, join or gift a $30/month Stripe subscription, buy merchandise through Stripe Checkout, pay a studio-set tattoo-service amount, and—while actively subscribed—access the Tattoo Party hub. Admins can manage openings, appointments, clients, public gallery entries, merchandise, memberships, bans, party settings, relics, and Studio Intelligence.

The active implementation is Firebase-based. The `NinthTide/entities/*.jsonc` Base44 files are legacy schema artifacts: the running frontend imports Firebase services, not the Base44 SDK. Some legacy schemas are now materially out of date (for example, membership statuses and consent v2 fields).

The strongest systems by code inspection are Firebase authentication and role documents, owner-scoped Firestore/Storage rules, two-way in-app messaging, appointment claiming/cancellation, Stripe server-side Checkout creation, webhook-based payment synchronization, the member party hub, and transactional tattoo-completion/inventory deduction.

The most important incomplete areas are:

- Consent is one mutable record per user in normal UI behavior, not an immutable per-procedure history.
- Consent is not linked to an appointment or tattoo session, and there is no staff consent review/signature workflow.
- Public completed tattoos are global gallery entries keyed only by typed client name, not client account or appointment.
- Client-uploaded “Current Tattoos” are not authoritative studio tattoo records.
- Appointment audience labels are not enforced; every authenticated client can query every available opening.
- “Push notification” behavior is only creation of a shared Firestore announcement; no push, email, or SMS provider exists.
- Notification preferences and the Change Password button are nonfunctional UI state.
- Most membership perks are documented text only; prices/discounts are not calculated by the application.
- Bans are enforced by the React route guard but not by Firestore/Storage rules or Firebase Authentication disablement.
- Refunds, rescheduling, consent versioning, inventory restock audit creation, supplier API integrations, experiment measurement, reward fulfillment, and product stock decrement are absent.

The application is best classified as a **Beta**, not production-ready. Its core architecture is real, but payment, privacy, consent-record integrity, authorization semantics, deployment consistency, and end-to-end operational workflows require verification and fixes before launch.

---

# 2. Complete Feature Inventory

## Authentication and account creation

- **Purpose:** Create and authenticate client accounts.
- **Who uses it:** Clients; system/backend.
- **How it works:** Firebase Email/Password registration creates an Auth user, writes `users/{uid}` with role `client`, and sends a verification email. Email/password and Google popup/redirect login are supported. Password reset sends a Firebase reset email.
- **Dependencies:** Firebase Authentication and Firestore.
- **Status:** **PARTIALLY OPERATIONAL**.
- **Evidence:** `src/services/authService.js`, `src/lib/AuthContext.jsx`, `src/pages/Login.jsx`, `Register.jsx`, `ForgotPassword.jsx`, `firestore.rules`.
- **Why not fully operational:** Email verification is sent but not required before app access. The Remember Me checkbox has no behavior. Change Password in Settings has no handler. Runtime provider configuration was not tested.

## Client onboarding and profile management

- **Purpose:** Persist contact, medical, emergency, social, clothing-size, profile-photo, and aftercare data.
- **Who uses it:** Client; staff can read all profiles.
- **How it works:** Onboarding creates one `clientProfiles` document with `ownerId`. Profile editing updates that document. Profile photos upload to Firebase Storage and store the download URL.
- **Dependencies:** Firebase Auth, Firestore, Storage.
- **Status:** **FULLY OPERATIONAL** by implementation; live persistence not runtime-verified.
- **Evidence:** `src/pages/Onboarding.jsx`, `Profile.jsx`, `src/services/dataService.js`, `storageService.js`, Firestore and Storage rules.
- **Caveat:** Nothing prevents multiple client-profile documents for one UID. Most reads silently select the first returned document.

## Digital consent

- **Purpose:** Collect preservice health screening, risk acknowledgments, procedure information, photo permission, and electronic signature.
- **Who uses it:** Client; staff can read/update records through rules, but no staff consent-management UI exists.
- **How it works:** The page loads the first profile and first consent document owned by the user. A new user creates a consent; a returning user updates the same record. A browser-generated PDF is produced with `html2canvas` and `jsPDF`.
- **Dependencies:** Firestore; client-side PDF libraries.
- **Status:** **PARTIALLY OPERATIONAL**.
- **Evidence:** `src/pages/ConsentForm.jsx`, `src/services/dataService.js`, `firestore.rules`.
- **Gaps:** No per-procedure record, appointment ID, immutable history, version list, changed-information detection, staff retrieval UI, server PDF archive, or staff signature workflow. Clients can edit an already signed record. The PDF is generated locally and is not stored.

## Aftercare library

- **Purpose:** Provide ointment and transparent-film guidance.
- **Who uses it:** Authenticated clients/staff.
- **How it works:** Static application content at `/aftercare` with external reference links.
- **Dependencies:** None beyond the frontend.
- **Status:** **STATIC / MOCKED** (intentionally static informational content).
- **Evidence:** `src/pages/Aftercare.jsx`, route in `src/App.jsx`, dashboard quick link.

## Appointment availability, requests, approval, cancellation, and payment

- **Purpose:** Let staff post openings and clients request them; manage confirmation and service payment.
- **Who uses it:** Client, admin; artist has Firestore permissions but the main admin page denies non-admin roles.
- **How it works:** Staff creates an `appointments` document with status `available`. A client claims it by changing ownership and status to `requested`. Admin approves/declines/cancels and can set `serviceAmountCents`. A confirmed/completed appointment can open Stripe Checkout for one-time service payment. Either side can cancel allowed states.
- **Dependencies:** Firestore, Firebase Functions, Stripe Checkout, webhook.
- **Status:** **PARTIALLY OPERATIONAL**.
- **Evidence:** `src/pages/Appointments.jsx`, `admin/CreateAvailability.jsx`, `admin/AdminAppointments.jsx`, `functions/index.js`, Firestore rules.
- **Gaps:** No rescheduling, calendar integration, conflict detection, deposits, refunds, or automatic notifications on status change. Audience labels are not enforced. Consent and completed gallery records are not joined to appointments. Cancellation explicitly does not refund payment.

## Private studio messaging

- **Purpose:** Provide persistent one-to-one client/studio conversations.
- **Who uses it:** Clients and studio staff.
- **How it works:** Client messages have `ownerId` equal to the client, direction `inbound`, and `readByStudio=false`. Staff replies use the same owner with direction `outbound`. Realtime Firestore listeners populate client threads and the studio inbox. Batch updates manage read state. Staff directory display names come from profiles.
- **Dependencies:** Firestore realtime listeners and auth rules.
- **Status:** **FULLY OPERATIONAL** by implementation; live runtime not verified.
- **Evidence:** `src/services/messagingService.js`, `src/pages/Messages.jsx`, Firestore `messages` rules and emulator tests.
- **Limits:** No attachments, email/SMS/push alerts, typing indicators, delivery receipts, pagination beyond 200/500, archival, or message deletion UI.

## Client image galleries

- **Purpose:** Store a client’s current-tattoo photos and future reference images.
- **Who uses it:** Client owner; staff can read private records and files.
- **How it works:** Images upload to `users/{uid}/{category}/{timestamp-random-name}` in Firebase Storage. A Firestore document in `tattoos` or `referenceImages` stores the download URL and optional caption. Owners can add/edit captions and delete Firestore records.
- **Dependencies:** Firebase Storage and Firestore.
- **Status:** **PARTIALLY OPERATIONAL**.
- **Evidence:** `src/pages/Galleries.jsx`, `ImageUploader.jsx`, `GalleryGrid.jsx`, `storageService.js`, Firestore/Storage rules.
- **Gaps:** Deleting a record does not delete the Storage object. Captions provide the intended note use case (“left arm,” wording changes, liked portions), and staff can read them through Firestore, but no dedicated admin gallery browser is present. No annotations/drawing, metadata beyond URL/caption, file hash, original filename persistence, or appointment link exists.

## Public Drowned God tattoo gallery

- **Purpose:** Show studio-selected finished/healed tattoo work to all signed-in users.
- **Who uses it:** Admin creates/removes; all authenticated users read.
- **How it works:** Admin uploads finished and optional healed images and creates a `galleries` record with completion date, notes, and typed client name. Client gallery shows all records globally.
- **Dependencies:** Firestore and Storage.
- **Status:** **PARTIALLY OPERATIONAL**.
- **Evidence:** `src/pages/admin/UploadDrownedGod.jsx`, `src/pages/Galleries.jsx`, rules.
- **Gaps:** No client UID, artist UID, appointment ID, or tattoo-session ID. It does not automatically appear only in the relevant client’s gallery; it appears to every signed-in user. Removal leaves the Storage file behind. Records cannot be edited through UI.

## Tattoo completion and Studio Intelligence

- **Purpose:** Turn approved tattoo appointments into structured usage, cost, equipment, and analytics data.
- **Who uses it:** Staff.
- **How it works:** Completion collects machine, voltage, groupings, colors, ink-cap estimates, supply quantities, time, style, placement, size, notes, and optional images. One Firestore transaction validates inventory, deducts stock, writes `tattooSessions`, writes immutable `inventoryTransactions`, and marks the appointment completed. Client and appointment IDs are stored on the session.
- **Dependencies:** Firestore transactions and Storage.
- **Status:** **PARTIALLY OPERATIONAL**.
- **Evidence:** `studioIntelligenceService.js`, `CompleteTattooDialog.jsx`, `AdminAppointments.jsx`, `docs/studio-intelligence.md`, rules.
- **Why partial:** It is structurally end-to-end but not runtime-tested. Healing photos are entered at completion rather than a later healing visit. The tattoo session does not feed the client gallery. Free-text supply fields do not automatically map to inventory unless staff also enters a selected inventory deduction. No transaction is written for manual stock adjustments/additions despite documentation implying audit coverage.

## Inventory, analytics, reporting, equipment, experiments, purchasing

- **Purpose:** Staff operational intelligence.
- **Who uses it:** Staff at the rules layer; admin through current UI.
- **How it works:** Firestore stores inventory, equipment, experiments, suppliers, cart items, sessions, and audit events. Analytics are calculated in-browser from loaded tattoo sessions. Reports use rolling day windows. Purchasing is a manual cross-supplier planning cart. Recommendations are deterministic rules.
- **Dependencies:** Firestore.
- **Status:** **PARTIALLY OPERATIONAL**.
- **Evidence:** `src/pages/admin/StudioIntelligence.jsx`, `src/components/studio-intelligence/*`, `src/services/studio*`, `supplierService.js`, `recommendationEngine.js`.
- **Gaps:** No supplier API is connected; no automated purchasing; no exported report; no scheduled maintenance reminders; experiments have no mechanism to record variant observations or increment sample counts; deterministic recommendations are not AI/ML; inventory listing is unpaginated; manual quantity changes have no audit record.

## Membership and billing

- **Purpose:** Sell/manage the Order of the 9th Tide recurring membership at $30/month.
- **Who uses it:** Client, gift purchaser, admin, Stripe webhook.
- **How it works:** A Callable Function ensures a Stripe Product/Price at 3,000 cents monthly, creates/reuses the user’s Stripe Customer, and creates Checkout or Billing Portal sessions. Stripe subscription events upsert `memberships/{uid}`. Admin can immediately cancel a Stripe subscription or create a free studio-gift membership. Clients can purchase a recurring subscription for another existing client, billed to the purchaser.
- **Dependencies:** Firebase Auth/Functions/Firestore, Stripe Checkout, Billing, Portal, webhook, Secret Manager.
- **Status:** **PARTIALLY OPERATIONAL**.
- **Evidence:** `functions/index.js`, `commerceService.js`, `Membership.jsx`, `AdminClients.jsx`, `firestore.rules`.
- **Gaps:** Live/test mode is unknown; webhook deployment/configuration was not verified. There is no membership ledger/history, explicit grace-period policy, fixed-duration gift, expiration automation for studio gifts, or app-side reinstatement flow. Only Stripe subscription state is synchronized. Admin-created free membership never expires unless manually changed. The legacy schema does not reflect real statuses/fields.

## Merchandise commerce

- **Purpose:** Create products and sell them through Stripe Checkout.
- **Who uses it:** Client and admin.
- **How it works:** Admin creates Firestore products and invokes a server function to create/update Stripe Products and Prices. Client cart submits trusted product IDs and quantities to a server function; the server re-reads prices, creates an order, and opens Stripe Checkout. Webhook marks the order paid/processing. Admin manually marks paid orders fulfilled.
- **Dependencies:** Firestore, Storage, Firebase Functions, Stripe Checkout/webhook.
- **Status:** **PARTIALLY OPERATIONAL**.
- **Evidence:** `AdminProducts.jsx`, `Merch.jsx`, `AdminCommerce.jsx`, `functions/index.js`, rules.
- **Gaps:** No inventory quantity, variants/sizes, taxes, shipping rates, shipment/tracking, cancellations/refunds, or fulfillment notification. Firestore product deletion does not deactivate/delete the Stripe product or remove the uploaded file. Only `checkout.session.expired` with an order ID updates an expired merchandise order.

## Tattoo service payments

- **Purpose:** Let a client pay a studio-defined service amount by card in the app.
- **Who uses it:** Admin sets amount; client pays; webhook updates appointment.
- **How it works:** Admin sets cents on approved/completed appointment. Server validates ownership/status/amount, expires a previous open session, creates one-time Checkout, and writes status. Webhook stores payment intent/customer/amount and paid status.
- **Dependencies:** Stripe Checkout, Functions, Firestore.
- **Status:** **PARTIALLY OPERATIONAL**.
- **Evidence:** `AdminAppointments.jsx`, `Appointments.jsx`, `createServiceCheckout`, webhook.
- **Gaps:** No refunds, partial payments, tips, invoices, receipts inside app, disputed-payment handling, or asynchronous payment-success handler.

## Tattoo Party / member event

- **Purpose:** Member group chat, RSVP, date suggestions/voting, reference pool, and shared $450 event pool.
- **Who uses it:** Active members and staff.
- **How it works:** Active membership is checked in Firestore rules. Party collections stream in realtime. Members can chat, RSVP, suggest dates, vote once per suggestion, upload labeled references, and contribute $5–$450 through Stripe. Webhook marks contributions paid. Staff can cancel/reactivate the current party, remove records, and award relics.
- **Dependencies:** Firestore, Storage, Stripe Checkout/webhook.
- **Status:** **PARTIALLY OPERATIONAL**.
- **Evidence:** `TattooParty.jsx`, `AdminParty.jsx`, `partyService.js`, Functions, rules/tests.
- **Gaps:** No event instances/history, capacity limit, selected/winning date workflow, schedule, refunds, or automatic event creation when $450 is reached. One global `partySettings/current` and a lifetime contribution collection are used, so a new event has no clean data boundary. The term “Offering” or “Tide Gathering” is not implemented.

## Relics

- **Purpose:** Digital badges for clients.
- **Who uses it:** Admin awards; client owner views.
- **How it works:** Admin optionally uploads badge artwork and creates a `relics` record for a client. The client dashboard subscribes to the owner’s relics.
- **Dependencies:** Firestore and Storage.
- **Status:** **FULLY OPERATIONAL** by implementation; live runtime not verified.
- **Evidence:** `AdminParty.jsx`, `partyService.js`, `Dashboard.jsx`, Firestore/Storage rules.
- **Limits:** No automatic award rules, rarity, numbered series, revocation UI, or physical fulfillment.

## Trading cards and monthly physical rewards

- **Purpose:** Future collectibles and reward boxes.
- **Who uses it:** Intended members.
- **How it works:** Membership and merchandise pages display descriptions. A legacy `TradingCard` schema and Firestore collection mapping/rules exist, but there is no active management or client collection flow.
- **Dependencies:** None operational.
- **Status:** **PLANNED / NOT IMPLEMENTED** for trading-card collection/booster logic; **STATIC / MOCKED** for monthly boxes/rewards.
- **Evidence:** `Membership.jsx`, `Merch.jsx`, `NinthTide/entities/TradingCard.jsonc`, `dataService.js`.

## Notifications and preferences

- **Purpose:** Announce openings, memberships, and studio news.
- **Who uses it:** Staff creates; signed-in clients read.
- **How it works:** Creating an opening may create a `notifications` Firestore document. Dashboard and membership page query them. Appointment announcements can link to the opening.
- **Dependencies:** Firestore only.
- **Status:** **PARTIALLY OPERATIONAL** for in-app announcements; **STATIC / MOCKED** for preference controls and “push” wording.
- **Evidence:** `CreateAvailability.jsx`, `Dashboard.jsx`, `Membership.jsx`, `Settings.jsx`, rules.
- **Gaps:** No Firebase Cloud Messaging, service worker, email, SMS, device token, per-user delivery, read state, audience enforcement, or persisted preference. All signed-in users may read every notification.

## Account bans

- **Purpose:** Temporarily or permanently suspend client access.
- **Who uses it:** Admin.
- **How it works:** Callable Function writes `banType`, reason, and optional expiration to `users/{uid}`. `ProtectedRoute` blocks app rendering for a banned authenticated user.
- **Dependencies:** Functions and Firestore.
- **Status:** **PARTIALLY OPERATIONAL**.
- **Evidence:** `setClientBan`, `AdminClients.jsx`, `ProtectedRoute.jsx`.
- **Critical limitation:** Firebase Auth is not disabled and Firestore/Storage rules do not check ban state. A banned user’s credentials remain valid for direct SDK/API access.

---

# 3. Client Profiles

Primary storage is a Firestore document in `clientProfiles` with an immutable `ownerId` enforced on owner updates. It is created during onboarding and edited on the Profile page. Staff can read/update it under Firestore rules; another client cannot read it.

| Field | Stored where | Created/edited | Used elsewhere / consent |
|---|---|---|---|
| First/last name | `clientProfiles.first_name`, `last_name` | Onboarding/Profile | Dashboard greeting, admin client list, message directory, party name, consent client name |
| Birthday | `birthday` as `YYYY-MM-DD` | Onboarding/Profile | Admin list, consent snapshot, membership text does not calculate birthday discount |
| Address | `home_address` | Onboarding/Profile | Admin client view and consent snapshot |
| Phone/email | `phone_number`, `email`; auth email also in Firebase Auth and `users.email` | Onboarding/Profile; auth during registration | Admin view, consent snapshot, Stripe Customer email comes from `users`/Auth, not profile |
| Social accounts | `instagram`, `facebook`, `tiktok` | Onboarding/Profile | Not otherwise used |
| Shirt size | `shirt_size` | Onboarding/Profile | Admin view only; no fulfillment logic |
| Allergies | `allergies` | Onboarding/Profile | Admin view and copied into consent record |
| Skin conditions | `skin_conditions` | Onboarding/Profile | Admin view; not copied as a named consent snapshot field, though current screening has separate answers/details |
| Blood conditions | `blood_conditions` | Onboarding/Profile | Stored/displayed in Profile; notably omitted from AdminClients medical summary and consent snapshot fields |
| Medications | `current_medications` | Onboarding/Profile | Admin view and copied into consent record |
| Emergency contact | `emergency_contact_name`, `emergency_contact_phone` | Onboarding/Profile | Admin view. Consent v2 separately collects one `emergency_contact` string and does not automatically reuse these fields |
| Aftercare preference | `preferred_aftercare` | Onboarding/Profile | Admin view; aftercare page presents both rather than automatically selecting one |
| Profile photo | `profile_photo_url` | Profile upload | Messages directory/avatar |
| Membership | Separate `memberships/{uid}` | Stripe webhook/admin | Dashboard, membership, party authorization |
| Appointment history | Separate `appointments.ownerId` | Booking/admin | No profile subcollection; queried by owner |
| Tattoo session history | Separate `tattooSessions.clientId` | Completion transaction | Staff analytics only; no client history page |
| Client tattoo photos | Separate `tattoos.ownerId` | Client upload | Client dashboard/gallery |
| Reference images | Separate `referenceImages.ownerId` | Client upload | Client gallery; staff can read by rules |
| Notes | Appointment `client_notes`; image `caption`; tattoo session `notes`; public gallery `notes` | Context-specific | No consolidated client notes/history |
| Consent/signature | Separate `consentForms.ownerId` | Consent page | First record is loaded and updated |

Sensitive medical/contact data is protected from other clients by Firestore rules. Staff roles can read it. Storage files are private to owner/staff except party references and relic images. There is no field-level encryption, retention/deletion workflow, access log, or healthcare-specific compliance layer evident in the repository. The Settings statement that data is “not shared with third parties” is too broad: Firebase and Stripe are third-party processors, and image download URLs exist even though Storage rules still govern Firebase object access.

---

# 4. Consent & Client Forms

Actual lifecycle:

1. **Open:** `/consent` requires authentication. The page fetches the owner’s profile and consent records.
2. **Reuse:** Name, DOB, address, phone, email, allergies, and medications are taken from the profile. Several are read-only in the form.
3. **Enter/update:** Client answers 14 yes/no health questions, details, preservice risk acknowledgment, six consent acknowledgments, optional promotional photo choice, procedure details, and typed signature/date.
4. **Submit:** If every health question and required acknowledgment is complete, the page builds a version-2 payload.
5. **Storage:** If any consent already exists, it updates the first returned document. Otherwise it creates a `consentForms` document with `ownerId` and timestamps.
6. **Printing:** “Download Signed Copy” renders a hidden HTML representation to a browser-generated Letter PDF. The file downloads locally and is not uploaded or referenced from Firestore.
7. **Retrieval:** The same client page reloads the first consent. Staff has data permission but no consent-history/review UI.

Supported: profile creation, profile reuse, current information review, health entry, typed electronic signature, signature date, persistence, and client-side PDF download.

Not supported: new immutable consent for each procedure, historical consent list, appointment/procedure association, signature audit metadata (IP, auth time, hash, signer identity proof), change detection, previous versions, server timestamp used as legal signing time, archived PDF, staff signature workflow, or centralized staff retrieval. `artist_signature` is read-only in the client UI but no staff UI writes it.

**Status: PARTIALLY OPERATIONAL.** It can store a signed form, but it is not a defensible per-visit consent-history system because signed content can be overwritten by the client or staff.

---

# 5. Tattoo History

Three different concepts exist:

1. `tattoos`: client-uploaded “Current Tattoos,” containing `image_url`, optional `caption`, owner, timestamps. These are not necessarily tattoos performed by the studio.
2. `galleries`: admin-created public Drowned God tattoos with finished/healed URLs, completion date, notes, and a typed client name. These are not linked to a client account or appointment.
3. `tattooSessions`: structured studio-completion records linked to `clientId`, `artistId`, and `appointmentId`, with session/supply/cost data and optional healing photo URLs. These are not shown in the client gallery and do not create a public gallery record.

There is no single authoritative client tattoo-history screen combining these systems. Public gallery records can be deleted but not edited in UI. Client photo records can be captioned/deleted by the owner. Tattoo sessions have no edit/delete UI and are staff-only by rule. Touch-up is only a consent procedure-type choice and benefit text; no touch-up relationship or workflow exists.

**Status: PARTIALLY OPERATIONAL.** Studio completion history exists in structured data, but client-visible studio tattoo history and cross-system relationships are incomplete.

---

# 6. Client Image Galleries

The two intended private collections are technically separate:

- **Future references:** Firestore `referenceImages`; owner uploads and can add/edit a caption/note.
- **Client current tattoos:** Firestore `tattoos`; same storage/data pattern.

The note use case exists as the `caption` field and multiline edit modal, so text such as “Left arm” or wording modifications persists. Staff can read the records and files by security rule, but there is no dedicated admin page that organizes a selected client’s images/notes.

Storage provider: Firebase Storage. Path: `users/{uid}/{category}/{Date.now()}-{random}-{sanitizedFileName}`. Allowed client file types are JPEG, PNG, WebP, and PDF under the generic rule, up to just under 10 MB. The `ImageUploader` component itself uses an image input, so ordinary UI selects images. Firebase download URLs are stored in Firestore.

Delete behavior removes only the Firestore document. There is no `deleteObject` call; orphaned files remain and may continue consuming storage. No image editing/cropping/drawing, annotation coordinates, checksum, width/height, source filename field, or upload-state transaction exists.

Public tattoo images are readable by every authenticated user. Private tattoo/reference images are readable only by owner/staff. Party references are readable by all active members/staff. Relic images are readable by any signed-in user, though relic metadata is owner/staff scoped.

---

# 7. Messaging

Clients and staff can both initiate: a client creates the first inbound record; the studio inbox groups any messages by `ownerId`, and staff can reply. All messages persist in Firestore. Realtime listeners update both sides. Clients mark outbound messages read; studio marks inbound messages read. Unread counts are computed in memory.

Authorization is strong by rule: clients can create only inbound messages owned/sent by themselves and cannot spoof outbound studio messages; staff can create outbound messages. Other clients cannot read a thread. Emulator test cases exist for these conditions, although the suite could not be run in this environment.

No external messaging provider is used. There are no attachments, push/email/SMS notifications, subject editing (always “Studio conversation”), search, pagination after limits, or retention controls.

**Status: FULLY OPERATIONAL by code inspection; runtime verification unavailable.**

---

# 8–9. Membership and Stripe Integration

## Actual Stripe connection

Server-side Stripe operations live in `functions/index.js`; the browser calls named Firebase Callable Functions through `commerceService.js`. The secret key and webhook secret are Firebase Secret Manager parameters named `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`. No secret value is stored or reproduced here.

The application does not hardcode a Stripe account ID, Product ID, Price ID, Customer ID, Subscription ID, or PaymentIntent ID. IDs are created/retrieved at runtime and stored in Firestore. A Checkout integration identifier is hardcoded. The Stripe API version is explicitly pinned in the Functions code. Whether the supplied secret belongs to test or live mode is **UNKNOWN**.

## Client → Ninth Tide → Stripe → webhook → Firestore

1. Client is authenticated by Firebase.
2. Frontend invokes a Firebase Callable Function.
3. Function re-reads trusted user/product/appointment data and checks role/ownership.
4. Function creates or retrieves a Stripe Customer and stores `users/{uid}.stripeCustomerId` server-side.
5. Function creates Stripe Checkout or Billing Portal session and returns only its URL.
6. Browser navigates to Stripe-hosted UI.
7. Stripe calls the HTTPS `stripeWebhook` Function.
8. Function verifies the signature, rejects duplicate event IDs already recorded in `stripeEvents`, updates the relevant Firestore record, then records the event ID.

## Products/flows implemented

- Monthly membership: $30/month subscription.
- Gift membership: recurring subscription billed to purchaser, entitlement assigned to registered recipient.
- Merchandise: one-time Checkout with billing/shipping address and promotion-code support.
- Tattoo service: one-time Checkout for an admin-set appointment amount.
- Tattoo Party contribution: one-time $5–$450 Checkout.
- Billing Portal: customer payment/subscription management.
- Admin immediate subscription cancellation.

## Webhook events/branches handled

- `checkout.session.completed` for merchandise, service, and party contribution.
- `checkout.session.expired` only when an `orderId` is present (merchandise).
- Any event whose type starts with `customer.subscription.`.
- `invoice.payment_failed`.

Not handled: refunds, disputes, chargebacks, payment-intent failures, Checkout async success/failure, invoice paid, explicit membership history, merchandise/service cancellation cleanup, or email receipts inside the app. The duplicate-event check is not transactionally claimed before side effects, so concurrent delivery could repeat idempotent-looking writes and the final `create` can race.

Subscription state supports active/trialing, past_due, unpaid, paused, canceled, and other Stripe statuses in live documents even though the legacy schema lists only active/expired/pending/none. `renewal_date`, `cancelAtPeriodEnd`, source, gift UID, Stripe IDs, and timestamps are stored. No historical periods/payments, explicit grace rule, or scheduled studio-gift expiry exists.

**Overall Stripe status: PARTIALLY OPERATIONAL.** Server-side trust boundaries and webhook synchronization are implemented correctly in broad structure. Deployment, endpoint registration, secrets, live/test mode, and real event delivery were not verified.

---

# 10. Notifications

Only in-app, shared Firestore announcements are implemented. Staff opening creation may add a notification titled “Surprise Opening.” Dashboard renders recent records; appointment notifications containing an `appointmentId` link to the opening. Membership page renders records with type `membership`.

There is no email notification (apart from Firebase Auth mail), SMS, push notification, service worker, FCM initialization, token storage, or external provider. Settings toggles exist only in React state and reset on reload. Notification `audience` is stored but not applied by data reads or Firestore rules. Notification `read` is not managed per user.

**Status: PARTIALLY OPERATIONAL for shared in-app announcements; STATIC / MOCKED for push and preferences.**

---

# 11. Appointments / Scheduling

Scheduling exists as staff-posted availability rather than a general calendar. Admin can create, edit, and delete open slots. Clients can request a slot with notes and their profile name. Admin can approve, decline, cancel, complete, and set payment amount. Client can cancel requested or approved appointments. The Firestore rules constrain these transitions.

Missing: rescheduling, recurring availability, calendar sync, conflict prevention, buffer time, timezone field, reminders, waitlist, deposits, automatic membership-based eligibility/rates, and consent association. `members_only` and `existing_clients` labels are displayed but not enforced: any signed-in client can query and claim a document whose status is `available`.

**Status: PARTIALLY OPERATIONAL.**

---

# 12. Membership Perks / Discounts

| Intended perk | Actual status | Evidence |
|---|---|---|
| $100/hour member rate | **STATIC / MOCKED** | Comparison text only in `Membership.jsx`; no rate calculation |
| $80 member minimum | **STATIC / MOCKED** | Comparison text only |
| No deposit / $100 nonmember deposit | **STATIC / MOCKED** | No deposit field or Checkout flow |
| Free qualifying touch-ups / $80 nonmember | **STATIC / MOCKED** | Text only; no touch-up record/pricing rule |
| Friday the 13th deals | **PLANNED / NOT IMPLEMENTED** | Not found in current codebase |
| Black Friday deals | **PLANNED / NOT IMPLEMENTED** | Not found in current codebase |
| $50 birthday discount | **STATIC / MOCKED** | Text only; birthday stored but never used in commerce |
| Holiday promotions | **PARTIALLY OPERATIONAL** | Staff can publish generic announcements; no discount engine |
| Surprise availability | **PARTIALLY OPERATIONAL** | Opening and in-app announcement work; audience restrictions and push delivery do not |
| Member-exclusive events | **PARTIALLY OPERATIONAL** | Party hub authorization exists; event lifecycle incomplete |
| Monthly gift/reward box | **STATIC / MOCKED** | Descriptive membership cards only |
| Discounted original art | **STATIC / MOCKED** | Text only |
| Promotion codes | **PARTIALLY OPERATIONAL** | Stripe Checkout permits Stripe-configured promotion codes; app has no code/rule management |

No discount is calculated in repository code.

---

# 13. Events

The code implements a single global members-only Tattoo Party workspace with group chat, RSVP, date suggestions, votes, labeled reference images, cancellation status, and a Stripe-backed contribution pool targeting $450. Contributions are server-created and webhook-confirmed. Multiple active member accounts can suggest and vote.

Missing: Tide Gathering/Offering terminology, participant cap, event records, recurring schedule, chosen date, event start/end, location, contribution assignment to a specific event, close/reset/archive, refunds, and automatic pool-trigger behavior. Because collections are global, old chat/votes/references/contributions carry forward unless manually deleted.

**Status: PARTIALLY OPERATIONAL.**

---

# 14–15. Gift Boxes, Physical Rewards, Trading Cards, Curiosities, Collectibles

- Merchandise products, Stripe purchase, orders, and manual fulfillment are real.
- Relics are real digital badges with optional uploaded artwork.
- Monthly boxes, shirts/hats as membership fulfillment, shipping workflow, reward history, booster packs, automatic tattoo-card inclusion, card ownership, card numbers, rarity distribution, limited print runs, and “Curiosities of the Tide” are not implemented.
- A product category and legacy schema support the words “trading cards,” but the visible trading-card section explicitly says “Coming Soon.”

**Relics: FULLY OPERATIONAL by implementation. Merchandise: PARTIALLY OPERATIONAL. Monthly rewards/trading-card collection: STATIC / MOCKED or PLANNED / NOT IMPLEMENTED.**

---

# 16. Authentication & Authorization

## Roles

Firebase Auth proves identity. Firestore `users/{uid}.role` supports `client`, `artist`, and `admin`. New accounts are forced to `client` by both application logic and Firestore create rules. A client cannot change their role or inject a Stripe customer ID. RoleRoute limits the admin route to artist/admin, but `AdminDashboard` itself then requires `admin`, so artists cannot use that UI despite multiple texts and rules implying artist access.

## Database authorization

- Client profiles, consents, tattoos, references, messages, orders, memberships, and relics are owner/staff scoped.
- Products, public galleries, trading cards, and notifications are readable by all authenticated users and writable by staff.
- Orders and paid party contributions cannot be forged by clients.
- Studio Intelligence is staff-only; consumption transactions are immutable.
- Party data is active-member/staff only.

## File authorization

- Generic user uploads: owner can write, owner/staff read.
- Party references: owner writes; active members/staff read.
- Relic artwork: staff writes; all signed-in users read.
- File size/type restrictions are enforced.

## Gaps

1. Bans are UI-only enforcement; rules do not deny banned credentials.
2. Available appointment audiences are not authorized by membership/existing-client state.
3. Notifications ignore audience and are visible to all signed-in users.
4. Staff is a broad trust category: artist can read all medical profiles, consent, messages, images, orders, and intelligence data.
5. Profile and consent owner writes accept arbitrary additional fields; there is limited schema validation.
6. User-owned consent remains mutable and deletable, undermining record integrity.
7. No App Check, audit logging of sensitive reads/edits, MFA requirement, or session-revocation logic is evident.
8. Email verification is not enforced.

---

# 17. Database Architecture

Firestore is schemaless; the active contract is code plus rules, not the legacy JSONC files.

| Collection/document | Main relationships and fields |
|---|---|
| `users/{uid}` | Auth UID; email/displayName/role; Stripe customer ID; ban fields |
| `clientProfiles/{autoId}` | `ownerId → users.uid`; identity/contact/medical/social/preferences/photo |
| `appointments/{autoId}` | `ownerId → users.uid` after claim; date/time/status/audience/notes/service payment/tattooSessionId |
| `consentForms/{autoId}` | `ownerId → users.uid`; profile snapshot, screening, acknowledgments, procedure, signatures |
| `tattoos/{autoId}` | `ownerId → users.uid`; client-uploaded image URL/caption |
| `referenceImages/{autoId}` | `ownerId → users.uid`; reference URL/caption |
| `galleries/{autoId}` | Staff-owned public tattoo record; no client FK |
| `messages/{autoId}` | `ownerId → client UID`; sender ID, direction, body, read flags |
| `notifications/{autoId}` | Shared title/body/type/audience/appointmentId; no per-user state |
| `memberships/{uid}` | Document ID and `ownerId → users.uid`; Stripe subscription/customer/price/status/renewal/source |
| `commerce/membership` | Singleton Stripe membership Product/Price configuration |
| `products/{autoId}` | Catalog fields and Stripe Product/Price synchronization fields |
| `orders/{autoId}` | `ownerId → users.uid`; checkout snapshot, Stripe session/payment/customer, status, shipping/customer details |
| `stripeEvents/{eventId}` | Processed Stripe event IDs/types |
| `partySettings/current` | Single current party status/reason |
| `partyMessages` | Member owner/name/body/time |
| `partyDateSuggestions` | Member owner/name/date |
| `partyDateVotes/{suggestionId_uid}` | One vote per member/suggestion |
| `partyReferences` | Member owner/name/image/title/notes |
| `partyRsvps/{uid}` | One current RSVP per user |
| `partyContributions` | Owner/name/amount/Checkout/PaymentIntent/status |
| `relics` | Client owner/title/category/icon/image/award time |
| `inventoryItems` | Stock identity, quantity/unit/cost/vendor/threshold/expiration |
| `inventoryTransactions` | Immutable tattoo-consumption audit records |
| `tattooSessions` | Appointment/client/artist plus process, supplies, revenue, cost, photos, schema version |
| `studioEquipment` | Equipment dates/status/notes |
| `workflowExperiments` | Hypothesis/variants/metric/status/sample counters |
| `suppliers` | Manual supplier configuration/catalog data |
| `purchaseCartItems` | Manual multi-supplier planning cart |

Important actual chains:

- Firebase Auth UID → `users/{uid}` → `clientProfiles.ownerId`.
- Client UID → `memberships/{uid}` → Stripe Customer/Subscription/Price.
- Appointment owner UID → completion transaction → `tattooSessions.clientId` and `appointments.tattooSessionId`.
- Client UID → message `ownerId` → private conversation.
- Firestore product → Stripe Product/Price → order Checkout → webhook → Firestore order.

There are no database foreign keys, uniqueness constraints, migrations, or schema validators. `firestore.indexes.json` is empty. Reads intentionally avoid compound queries and often fetch up to a fixed limit then filter/sort client-side.

---

# 18. File & Image Storage

Provider: Firebase Storage, using the bucket configured by `VITE_FIREBASE_STORAGE_BUCKET`.

Paths:

- `users/{uid}/{category}/{timestamp-random-sanitizedName}` for ordinary uploads.
- Party references use category `party-references`.
- Relic images use `relic-images` and must be uploaded by staff into the staff uploader’s UID folder.

Allowed types: JPEG, PNG, WebP; generic user rule also allows PDF. Maximum size is less than 10 MB. The upload code stores only a download URL in the corresponding Firestore record. It does not store file size, MIME, original name, checksum, storage path, or width/height as database metadata.

No deletion function exists. Removing profile/image/gallery/relic metadata does not remove the object. No lifecycle/retention configuration is present. Files are not public under rules, but authenticated authorization is broad for public-gallery/relic contexts and Firebase download-token URLs should be treated as sensitive bearer-style links.

---

# 19. External Services

| Service | Purpose | Connection | Environment/config names | Relevant code | Status |
|---|---|---|---|---|---|
| Firebase Authentication | Email/password, Google, password reset, verification | Firebase Web SDK | Firebase `VITE_*` configuration | `firebase.js`, `authService.js` | Implementation present; runtime provider verification unavailable |
| Cloud Firestore | Primary database and realtime listeners | Firebase Web/Admin SDK | Project ID/client config; Admin SDK runtime identity | services, Functions, rules | Implementation present; client config set locally |
| Firebase Storage | User and studio uploads | Firebase Web SDK | `VITE_FIREBASE_STORAGE_BUCKET` | `storageService.js`, `storage.rules` | Implementation present; live upload untested |
| Firebase Functions | Trusted commerce/admin endpoints and webhook | Callable/HTTPS Functions, Node 22 | Firebase project config | `functions/index.js`, `firebase.json` | Implementation present; deployment unknown |
| Firebase Secret Manager/Functions params | Stripe secrets | `defineSecret` | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | `functions/index.js` | Required; values/deployment intentionally unknown |
| Stripe | Checkout, subscriptions, Portal, catalog, payments, webhook | Stripe Node SDK server-side | Secret Manager names above; IDs in Firestore | Functions and commerce UI | Implementation present; test/live and endpoint health unknown |
| Google Fonts | Font assets | Browser CDN | None | `index.html` | Active external asset request |
| AAD/Saniderm sites | Aftercare source links only | Ordinary browser links | None | `Aftercare.jsx` | Static links, not service integrations |

Not found: Supabase, Base44 runtime SDK, email marketing provider, SMS provider, push provider, analytics SDK initialization, Sentry/monitoring, calendar provider, or shipping/fulfillment provider.

---

# 20. Environment Variables & Configuration

| Name | Controls | Required/fallback | Repository status |
|---|---|---|---|
| `VITE_FIREBASE_API_KEY` | Firebase web client | Required; app throws if absent | Present and nonempty in `.env.local`; example blank |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase Auth domain | Required | Present/nonempty locally |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project | Required | Present/nonempty locally; `.firebaserc` maps default project |
| `VITE_FIREBASE_STORAGE_BUCKET` | Storage bucket | Required | Present/nonempty locally |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase web config | Optional in code | Present/nonempty locally; no FCM implementation |
| `VITE_FIREBASE_APP_ID` | Firebase web app ID | Required | Present/nonempty locally |
| `VITE_FIREBASE_MEASUREMENT_ID` | Analytics measurement ID | Optional | Listed in example but absent from local name inventory; Analytics SDK is not initialized |
| `STRIPE_SECRET_KEY` | Server Stripe API access | Required for Stripe Functions; no fallback | Firebase Functions secret, not local env |
| `STRIPE_WEBHOOK_SECRET` | Verify Stripe webhook signatures | Required for webhook; no fallback | Firebase Functions secret, not local env |

Other important configuration:

- Firebase default project: configured in `.firebaserc`.
- Functions region: `us-central1`.
- Functions runtime: Node.js 22.
- Stripe API version: pinned in server code.
- Allowed return hosts: hardcoded allowlist in Functions.
- Membership amount: hardcoded at 3,000 cents/month in Functions and $30 display constant in frontend.

No secret values are included in this report.

---

# 21. Operational Status Matrix

“End-to-End Tested” means tested during this audit, not merely represented by code/tests.

| Feature | Status | Backend | Database | External Service | End-to-End Tested | Notes |
|---|---|---|---|---|---|---|
| Email/password registration/login | PARTIALLY OPERATIONAL | Firebase Auth | users | Firebase | No | Verification not enforced |
| Google login | PARTIALLY OPERATIONAL | Firebase Auth | users | Google/Firebase | No | Provider configuration unknown |
| Password reset | PARTIALLY OPERATIONAL | Firebase Auth | none | Firebase email | No | Change Password button inert |
| Roles and route guards | PARTIALLY OPERATIONAL | Client + rules | users | Firebase | No | Artist/admin UI mismatch |
| Client profiles | FULLY OPERATIONAL | Firebase | clientProfiles | Firebase | No | Multiple-profile uniqueness absent |
| Medical data protection | PARTIALLY OPERATIONAL | Rules | clientProfiles/consents | Firebase | No | Strong owner rules; no audit/encryption/retention |
| Digital consent | PARTIALLY OPERATIONAL | Firebase | consentForms | Firebase | No | Mutable single record; not per procedure |
| Consent PDF download | PARTIALLY OPERATIONAL | Browser only | none | none | No | Generated locally, not archived |
| Aftercare | STATIC / MOCKED | none | none | source links | N/A | Informational content |
| Availability creation/edit/delete | FULLY OPERATIONAL | Firebase | appointments | Firebase | No | Admin UI |
| Audience-restricted availability | INCOMPLETE | Rules/data service | appointments | Firebase | No | Labels stored, access not enforced |
| Appointment request/approval | FULLY OPERATIONAL | Firebase | appointments | Firebase | No | State transitions implemented |
| Appointment cancellation | PARTIALLY OPERATIONAL | Firebase | appointments | Firebase/Stripe separate | No | No refund or notification |
| Rescheduling | PLANNED / NOT IMPLEMENTED | none | none | none | No | Not found |
| Tattoo-service payment | PARTIALLY OPERATIONAL | Functions/Stripe | appointments | Stripe | No | No refund/dispute/async flow |
| Private messaging | FULLY OPERATIONAL | Firebase realtime | messages | Firebase | No | No attachments/external alerts |
| Client tattoo photos | PARTIALLY OPERATIONAL | Firebase | tattoos | Storage | No | Self-uploaded, not studio history |
| Reference images and notes | PARTIALLY OPERATIONAL | Firebase | referenceImages | Storage | No | Captions work; no admin browser/annotations |
| Public studio gallery | PARTIALLY OPERATIONAL | Firebase | galleries | Storage | No | Global; no client/appointment link |
| Membership checkout | PARTIALLY OPERATIONAL | Functions | commerce/memberships/users | Stripe | No | Deployment/test-live unknown |
| Billing Portal/cancellation | PARTIALLY OPERATIONAL | Functions | memberships | Stripe | No | App synchronization depends on webhook |
| Gift membership purchase | PARTIALLY OPERATIONAL | Functions | memberships | Stripe | No | Recurring purchaser subscription only |
| Admin free membership | PARTIALLY OPERATIONAL | Function | memberships | none | No | No expiry/history |
| Membership perks/discounts | STATIC / MOCKED | none | none | none | No | Text, not calculated |
| Merchandise catalog sync | PARTIALLY OPERATIONAL | Functions | products/commerce | Stripe | No | Delete does not deactivate Stripe record |
| Merchandise checkout/order | PARTIALLY OPERATIONAL | Functions/webhook | orders | Stripe | No | No tax/stock/refund/shipping workflow |
| Fulfillment | PARTIALLY OPERATIONAL | Client update by staff | orders | none | No | Manual status only |
| In-app announcements | PARTIALLY OPERATIONAL | Firebase | notifications | Firebase | No | Shared; audience/read state not enforced |
| Push/email/SMS notifications | PLANNED / NOT IMPLEMENTED | none | none | none | No | No provider/code |
| Notification settings | STATIC / MOCKED | none | none | none | No | Local state only |
| Tattoo Party chat | FULLY OPERATIONAL | Firebase realtime | partyMessages | Firebase | No | Single global party |
| Party RSVP/date voting | PARTIALLY OPERATIONAL | Firebase | partyRsvps/suggestions/votes | Firebase | No | No chosen-date/event history |
| Party reference pool | PARTIALLY OPERATIONAL | Firebase | partyReferences | Storage | No | Active members share access |
| Party contribution pool | PARTIALLY OPERATIONAL | Functions/webhook | partyContributions | Stripe | No | No per-event reset/refund |
| Party cancellation | PARTIALLY OPERATIONAL | Firebase | partySettings/current | Firebase | No | Global status only |
| Relics | FULLY OPERATIONAL | Firebase | relics | Storage | No | Manual awards |
| Trading cards | PLANNED / NOT IMPLEMENTED | none | legacy mapping only | none | No | Coming Soon |
| Monthly boxes/rewards | STATIC / MOCKED | none | none | none | No | Descriptive content only |
| Inventory | PARTIALLY OPERATIONAL | Firebase | inventoryItems | Firebase | No | CRUD works; adjustment audit missing |
| Tattoo completion/deduction | PARTIALLY OPERATIONAL | Firestore transaction | tattooSessions/transactions/appointments | Firebase | No | Strong atomic design; not live-tested |
| Analytics/reports | PARTIALLY OPERATIONAL | Browser calculations | tattooSessions | Firebase | No | No exports/scheduled jobs |
| Supplier comparison/cart | STATIC / MOCKED | Manual adapter | suppliers/cart | none | No | Manual offers; no API/checkout |
| Equipment | PARTIALLY OPERATIONAL | Firebase | studioEquipment | Firebase | No | Basic records; no reminders/history |
| Experiments | INCOMPLETE | Firebase | workflowExperiments | Firebase | No | Cannot record samples/outcomes |
| Bans | PARTIALLY OPERATIONAL | Function + route guard | users | Firebase | No | Not enforced in rules/Auth |
| Security rules | PARTIALLY OPERATIONAL | Firebase rules | all | Firebase | No | Test suite exists but could not run |

---

# 22. Critical Gaps

## CRITICAL

1. **Consent record integrity:** A signed consent can be updated or deleted by its owner and is not immutable, versioned, or tied to the procedure. This can cause loss of the actual form signed for a visit.
2. **Ban security boundary:** A ban blocks React UI only. It does not disable Firebase Auth or deny Firestore/Storage requests from the banned credential.
3. **Audience authorization failure:** “Members only” and “existing clients” availability/notifications are readable and claimable by any signed-in client. The labels imply protection that does not exist.
4. **Payment operations unverified:** Stripe secrets, webhook registration, deployed Functions, event delivery, and test/live mode were not verified. Payment-dependent workflows should not be treated as launch-ready solely from code.

## HIGH

1. No refund flow for paid appointment cancellation, merchandise, party contribution, or admin cancellation consequences.
2. Public tattoo records are not linked to the actual client/appointment/session; client tattoo history can be incorrect or globally exposed by design.
3. Storage deletion is missing, causing orphaned files and undermining deletion/retention promises.
4. No immutable membership or payment history; only current entitlement/order state remains.
5. Settings claims and controls overstate functionality: notification preferences do not persist, Change Password does nothing, and “not share with third parties” ignores service processors.
6. Security emulator tests cannot run from a clean checkout using declared dependencies because `firebase-tools` is absent.
7. No email-verification enforcement, App Check, MFA policy, or sensitive-access audit.

## MEDIUM

1. Many reads cap at 50/100/500 and sort/filter in the browser, producing incomplete views as data grows.
2. Errors are frequently swallowed with `.catch(() => [])` or empty catch blocks, making production failures look like empty data.
3. No rescheduling, reminders, timezone, conflict prevention, or calendar integration.
4. Product quantity/variants/tax/shipping/tracking are absent.
5. Party data lacks event boundaries, history, selected date, and pool resets.
6. Studio Intelligence manual adjustments lack audit records; experiments cannot collect outcomes; reports cannot export.
7. Main production bundle is large and not code-split.
8. Legacy Base44 schemas conflict with active Firebase fields and can mislead future development.

## LOW

1. Remember Me checkbox is inert.
2. Aftercare preference does not tailor the default guide.
3. No search/filter/pagination in large admin lists.
4. No message attachments or typing indicators.
5. Base44 favicon/reference remnants remain despite Firebase runtime.

---

# 23. What I Thought It Did vs What It Actually Does

## Definitely implemented

- Real Firebase authentication code and owner/role documents.
- Persistent client profiles with medical/contact/preferences.
- Firestore-backed availability, booking states, cancellation, and admin-set payment amounts.
- Persistent realtime client/studio messaging with read state.
- Separate private client tattoo/reference image collections with captions.
- Stripe server functions for membership, gifts, merchandise, service payments, party contributions, Portal, and catalog sync.
- Stripe webhook branches that synchronize core order/payment/subscription records.
- Active-member Firestore authorization for the Tattoo Party.
- Party chat, RSVP, date votes, references, contribution display, cancellation, and relic awards.
- Transactional tattoo completion with inventory deduction and audit event.
- Inventory/equipment/manual purchasing/analytics/reporting foundations.

## Partially implemented

- Consent: real form/persistence/PDF, but not a historical per-procedure legal record.
- Tattoo history: three disconnected stores rather than one client-linked history.
- Membership: real subscription architecture, but no history/grace/gift expiry verification.
- Commerce: real Checkout/order flow, but operational fulfillment/refunds/stock/tax are incomplete.
- Notifications: real shared in-app records, not push notifications.
- Bans: real database flag and route block, not backend authorization.
- Events: real collaboration/pool features, no distinct event lifecycle.
- Studio Intelligence: real structured data and calculations, several modules still minimal.

## Static/mock

- Membership rate/minimum/deposit/touch-up/birthday/original-art benefits.
- Monthly gift boxes/reward drops.
- Notification preferences.
- Change Password button.
- Supplier price comparison until data is entered manually.
- Aftercare is intentionally static educational content.

## Not found in the current codebase

- Friday the 13th or Black Friday rule engine.
- Automated birthday discounts.
- Rescheduling and calendar integration.
- SMS, push, or general transactional email provider.
- Client-specific completed-studio-tattoo gallery association.
- Consent history/version diff/appointment association.
- Refund/dispute workflow.
- Physical box or collectible fulfillment history.
- Booster packs, card ownership/numbers/limited runs, or Curiosities of the Tide.
- Event capacity, selected date, or distinct Tide Gathering records.
- Supplier APIs or automated purchasing.
- Real machine-learning recommendation service.

## Unknown

- Whether Firebase Authentication providers are enabled exactly as code expects.
- Whether current Firestore/Storage rules and Functions are deployed at the same revision as this working tree.
- Whether Stripe secrets are test or live, and whether the webhook endpoint subscribes to required events.
- Whether live Checkout, Portal, and webhooks currently succeed.
- Whether existing production data conforms to current fields and document IDs.
- Whether required Firestore queries will need indexes at production scale.

---

# 24. Runtime Verification

## Verified by actual execution

- ESLint passes.
- TypeScript/jsconfig checking passes.
- Vite production build passes.
- The dependency graph resolves sufficiently to compile 1,987 modules.

## Verified by code inspection only

- Auth flows and role creation.
- Firestore persistence and realtime subscriptions.
- Consent submission and browser PDF logic.
- Image upload paths/rules.
- Messaging lifecycle.
- Appointment transitions.
- Stripe session/function/webhook flow.
- Membership synchronization.
- Party and Studio Intelligence transactions.

## Not verified at runtime

- Actual Auth registration/login/verification/reset.
- Firestore live writes/reads.
- Storage upload/download/delete behavior.
- Consent PDF rendering in a signed-in browser.
- Stripe Checkout/payment/subscription/Portal/webhook.
- Firebase Functions deployment.
- Live notification data.
- Security rules emulator suite (blocked by missing `firebase-tools`).
- Dependency vulnerability status (registry audit endpoint unavailable).

The repository includes meaningful authorization tests in `tests/firebase-rules.test.mjs`, but a test file is not a passing test result.

---

# 25. Final Assessment

## Ninth Tide Current State: **Beta**

This is beyond a prototype: it has real persistence, real server functions, real security rules, real Stripe flow code, and coherent role-specific workflows. It is not a production candidate yet because legally important consent records are mutable, advertised audience restrictions are unenforced, bans are not a backend security control, payment operations have not been verified here, and several user-facing promises are static text rather than business logic.

### 1. What Ninth Tide already does extremely well

- Uses server-side Stripe operations rather than exposing secrets or trusting browser prices.
- Has a clear Auth UID/owner model and meaningful Firestore/Storage authorization.
- Implements private realtime messaging cleanly.
- Uses an atomic transaction for tattoo completion and inventory deductions.
- Structures party contributions and merchandise orders so clients cannot forge paid status.
- Separates client/private images, public studio work, and staff operational data.

### 2. What is currently incomplete

- Per-procedure consent lifecycle and immutable history.
- Unified client-linked tattoo history.
- Scheduling beyond posted openings.
- Refunds, rescheduling, fulfillment, physical rewards, discount enforcement, event instances, experiments, and supplier integrations.

### 3. What needs testing

- Every live Auth provider and reset/verification email.
- Rules suite in CI and against emulator.
- Stripe test Checkout for all five payment types, webhook replay/idempotency, cancellation, failed invoice, gift membership, and Portal.
- Storage ownership and file cleanup.
- Consent save/reload/PDF with realistic long values.
- Production data volume beyond list limits.

### 4. What needs security review

- Consent immutability, retention, signer evidence, and legal requirements.
- Ban enforcement at Auth/rules level.
- Appointment/notification audience rules.
- Staff access scope to medical data and audit logging.
- App Check, MFA for staff, email verification, privacy disclosures, and data deletion workflow.

### 5. What needs external-service configuration

- Confirm Firebase providers, deployed rules, Storage bucket, Functions revision, and Secret Manager grants.
- Confirm Stripe account mode, Product/Price ownership, webhook URL/events/signing secret, Billing Portal settings, payment methods, taxes, receipts, and refund policy.
- Add monitoring/error reporting before public use.

### 6. What should be fixed before launch

1. Make consent records immutable per appointment/procedure and give staff a review/sign workflow.
2. Enforce bans and audience restrictions in backend rules/functions.
3. Run rules tests from declared dependencies and add Functions/webhook tests.
4. Complete Stripe test-mode acceptance and refund/cancellation handling.
5. Link studio tattoo records to client, appointment, and tattoo session.
6. Implement actual notification semantics or rename the current “push” behavior honestly.
7. Implement file deletion/retention and correct privacy language.
8. Remove silent error swallowing for critical operations.

### 7. What can safely wait until after launch

- Trading cards and booster packs.
- Advanced supplier APIs/automated purchasing.
- Machine-learning recommendations.
- Rich image annotation and message attachments.
- Advanced experiment analysis.
- Calendar integrations, provided manual scheduling remains the clearly documented operating model.

