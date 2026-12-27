# Mobile inbox and new-account alerts

Released with Android `0.1.3-beta` (version code 4).

## Messaging

The studio inbox shows client conversations and unread counts without opening a thread automatically. Selecting a client opens a dedicated conversation route (`/messages?client=<uid>`); the client list is hidden. **Inbox** and browser/Android history navigation return to the list. Opening a conversation marks that conversation's inbound messages read. Other conversations remain unread. The composer is scoped to the selected client and resets when changing clients; failed sends retain their text and display an error. The mobile conversation has its own scrolling message area with the reply composer below it, rather than placing the entire client directory above the composer.

## Account alerts

`notifyAccountCreated` is a Firebase Authentication account-creation trigger (1st generation, Node 22, us-central1). It creates a deterministic `studioAlerts/account_<uid>` record and notifies registered Android devices belonging to active admins. Existing accounts are not backfilled. Google first sign-ins and email registrations are both covered; this records account creation, not successful email verification or completed onboarding.

Admins see the latest 50 alerts in **Studio alerts**, with an unread navigation badge and a **Mark read** action. Clients and artists cannot read account alerts or register admin notification devices. Clients and admins cannot forge alert creation through Firestore. Push notification text contains no client name, email, or health/identity data; details remain in the admin-only screen.

On Android, enable **Settings → Notifications → Enable account alerts on this phone**, and approve Android's notification permission. Opening the notification navigates to Studio alerts. Denying permission leaves in-app alerts available. A per-phone disable action is provided. Signing out removes the current device registration and unregisters push on that device; re-enable after signing back in. Android/iOS web browsers receive the in-app inbox, not native push. This feature does not add message or appointment push notifications.

The backend sends through FCM, removes invalid device tokens, and retries transient errors. Repeated account events reuse one alert document, completed deliveries are skipped, and Android notification tags group retries. Like other event/push systems, delivery is not an exactly-once guarantee. No registered device means an in-app alert only; registering later does not replay old pushes. Android can suppress notifications when the app is force-stopped or OS notification settings disable delivery.

## Verification

- 34 Firestore/Storage emulator tests passed, including admin-only alert access, server-owned alert creation, valid device registration, and ownership restrictions.
- 17 backend tests passed, including account-alert privacy, active-admin targeting, duplicate event handling, invalid tokens, and transient retry handling.
- Lint, type checking, web build, Android bundle sync, and native APK compilation passed.
- A 390×844 browser check verified inbox → dedicated client thread → Back, no composer on the inbox, and readable thread layout. A real signup generated an in-app alert; mark-read cleared the QA admin's unread badge.
- The user's Samsung registered its FCM token with Android notification permission granted. A second real test signup resulted in FCM success for one registered phone. The user confirmed receipt and tapping the notification opened Studio alerts.
- Temporary QA accounts were disabled and the temporary QA admin role removed. The intentionally persistent dummy client used for manual testing remains available.

Firebase rules and the account-created function deploy through the existing Firebase CLI workflow. The web frontend uses the existing owner-private Sites project; no audience change is included.
