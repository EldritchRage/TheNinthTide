# Studio workflow beta — November 18, 2026

## Scope and cost decision

The owner chose a $0 AI-service budget, minimal additional providers, and approval before bookings, client replies/designs, or purchases. No model API, paid inbox service, supplier ordering service, or new recurring subscription was provisioned. This release is a native/rules-based **Studio workflow**, not an AI chatbot. Existing Firebase hosting, database, storage, and Functions usage still applies.

Automatic Gmail/Yahoo monitoring, Instagram API ingestion, private Snapchat monitoring, live supplier/Amazon price search, and AI-generated quotes/replies remain deferred. The app does not request SMS inbox access. Snapchat Login Kit does not expose private messages, and Play restricts SMS permissions; a generic tattoo app must not assume it can silently read those inboxes. Sources: [Snap Login Kit](https://www.developers.snap.com/snap-kit/login-kit/overview), [Play SMS restrictions](https://support.google.com/googleplay/android-developer/answer/10208820).

## Shipped in Android 0.2.0-beta / version code 6

- Admin-only inquiry board: source, contact, linked client, quote, preparation notes, special conditions, and stages from inquiry through scheduling. New inbound app messages are captured for manual triage; they are not semantically classified as tattoo inquiries. Manual inquiry records support SMS, Snapchat, Instagram, Gmail, Yahoo, and other sources.
- Native Android plain-text Share target. Selected text can be shared into The Ninth Tide where the source app supports it; otherwise copy/paste the relevant text into an inquiry. Review and save it explicitly. One pending shared draft is retained locally at a time, capped at 10,000 characters; the inquiry summary accepts 5,000 characters and warns about truncation. Save or discard before sharing another. Screenshots/attachments and full external inbox histories are not imported. Sign-out clears a pending native draft.
- Private, versioned design reviews in the client conversation. Admins deliberately choose the linked client, upload a JPG/PNG/WebP under 8 MB, and send the design. Clients view the full image inside the app and approve or request changes with feedback. Only the current version and its actual client can update approval. A new version invalidates earlier approval; relinking cannot transfer approval between clients. Design approval is not a tattoo consent/waiver, payment, or booking.
- An explicitly confirmed workflow booking requires a quote, the current client's design approval, reviewed special conditions, and a conflict-free time. Existing Create Availability and appointment approval also use server conflict checks. Direct staff Firestore writes cannot bypass appointment creation, movement, or approval checks. Existing appointments are not automatically moved or cancelled.
- Reorder review uses the owner's actual inventory and 30 days of logged consumption. Missing history yields no forecast; invalid stock requires review. No existing inventory was present during UI verification. Supplier promotions can be pasted and saved against a specific existing inventory item, including price, expiry, and an HTTPS product link. No email content is fetched automatically and no order is placed. Pack size, shipping, tax, stock, and price must be verified manually.

## FamilyWall and scheduling rules

FamilyWall documents displaying its events in Android's native calendar by enabling its Calendar permission. This is the integration used here; no additional calendar provider or OAuth inbox scopes are needed. [FamilyWall Android calendar instructions](https://support.familywall.com/en/support/solutions/articles/47001239554-display-familywall-events-in-your-android-calendar).

1. Allow FamilyWall Calendar permission in Android settings and verify its events appear in the phone's calendar.
2. In The Ninth Tide, open **Studio workflow → Rules & family calendar → Choose Android calendar**, allow read access, select the relevant calendar, and sync it.
3. Only busy intervals for yesterday through the next 90 days are saved. Event titles/descriptions and account names are not sent to Firebase. Cancelled and explicitly free events are excluded; unknown availability is treated as busy. Recurring instances come from Android's calendar provider. All-day boundaries are converted to the studio time zone.
4. Sync enables required family-calendar protection. Native scheduling checks refresh the selected device calendar before a new opening, appointment approval, slot check, or workflow booking. Web scheduling uses the saved snapshot; snapshots older than 15 minutes, from another time zone, or outside their covered range block new scheduling when protection is enabled. Permission/read failures preserve the last good snapshot and do not treat the calendar as empty.
5. Device calendar data may lag FamilyWall. The snapshot's age confirms the phone was read recently, not that FamilyWall's upstream sync is current. Verify a known family event blocks the matching time before relying on this for beta. This is read-only inward integration; app appointments are not written back to FamilyWall, and the app does not continuously sync in the background.

Rules support an IANA time zone, before/after buffers, and recurring no-booking windows by weekday, including overnight windows. No working hours were invented for the owner; the initial blocked-window list is empty until configured. Nonexistent or ambiguous local booking times during daylight-saving transitions are rejected. Existing reservations/openings also block conflicts. A transaction lock plus appointment-query reads serialize scheduling mutations.

## Security and deployment

Admin-only Firestore collections: `studioLeads`, `studioWorkflow`, and `supplyOffers`. Lead/config changes and all design responses are handled by callables with role/ownership/ban checks. Clients cannot forge design-review messages or approval records. Designs live in immutable `designs/{clientId}/{assetId}/{filename}` objects, readable only by that client or staff. Images are loaded as authenticated blobs, not public download links. Bucket CORS was configured for known web/native app origins only; see `storage.cors.json`. It does not grant unauthenticated access.

Functions: `captureStudioInquiry`, `saveStudioLead`, `getStudioSupplyReview`, `saveStudioPolicy`, `syncStudioFamilyBusy`, `checkStudioSlot`, `saveStudioOpening`, `approveStudioAppointment`, `sendStudioDesign`, `respondStudioDesign`, and `scheduleStudioLead`. Deploy their source plus Firestore/Storage rules and coordinate the frontend/native update: older apps' direct appointment-creation/approval writes are now rejected by rules.

Google Play Data safety/privacy disclosures must include optional calendar busy-time collection and inquiry/design data before store submission. No broad SMS, contacts, or mail permissions were added. Android requests only read access to selected device calendar data after the admin initiates setup.

## Verification

- 27 backend tests: scheduling/time zones/DST, buffers, overnight boundaries, existing conflicts, stale calendar handling, role/ban checks, design ownership/version invalidation, client relinking, manual approval, special conditions, serialized competing bookings, and authoritative inquiry timestamps; existing payment/consent tests also pass.
- 37 Firestore/Storage emulator tests, including private workflow data, immutable/private design images, forged client approvals/messages, and direct scheduling bypass attempts.
- Six existing helper tests, lint, type checking, Android/web builds, and APK compilation.
- Live test: a labeled dummy client received a placeholder design, loaded the private image, approved it in Messages, and moved the inquiry to ready-to-schedule. Scheduling with unreviewed special conditions was rejected. A native plain-text share intent was captured as a local draft. An inbound dummy-client message generated an inquiry through the deployed Firestore trigger.
- The selected Android calendar saved 149 busy intervals. A proposed overlapping upcoming time and a time outside the calendar's synced range were rejected. No test booking was created because the checked times were blocked; successful booking creation and concurrent-conflict behavior are covered by the backend suite. Confirmation that the selected source matches the intended FamilyWall calendar remains a user check.
- QA staff access is temporary and is removed after verification. The original manual-test client remains usable. Test-only inquiry/design records are labeled; archived QA leads are hidden from the workflow list.


## FamilyWall event colors (0.2.2-beta)

Explicit Android event colors classify red as bills (visible to staff, never booking conflicts), orange as tattoos, and yellow/blue as outside-work obligations (busy). Clients receive only generic Unavailable blocks; bill events and categories are omitted. Missing or unrecognized colors remain busy, including older snapshots. Calendar default colors are not used to exempt events. Refresh the native schedule or saved calendar after updating to import color categories; FamilyWall must export individual event colors for automatic classification. No titles or descriptions are uploaded.
