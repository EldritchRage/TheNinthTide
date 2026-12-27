# Android app launch

The first Android foundation uses Capacitor 8.6.2 with the existing React/Firebase application. iPhone users continue using the mobile website. No iOS project is generated.

## Project identity

- Display name: The Ninth Tide
- Initial application ID: `com.drownedgodstudio.ninthtide`
- Initial version: `0.1.0-beta` / version code `1`
- Android minimum API 24; compile/target API 36 (Capacitor template defaults)

Confirm the application ID before the first Play upload; it becomes the permanent identity of the listing. There is no Play Console listing or release signing identity yet.

## Local development

Install Node 22 or 24, Android Studio, Android SDK platform 36, and Java 21. Existing tooling was detected on this Windows machine. The repository currently has an existing Sites-plugin/Vite peer-version mismatch, so dependency installation uses `npm ci --legacy-peer-deps`; a framework upgrade is a separate change.

```powershell
npm ci --legacy-peer-deps
npm run android:sync
npm run android:open
```

`android:sync` builds into `dist-android` and copies that bundle into the native project. The Android build omits the website hosting plugins and server worker. `npm run build` continues to build the website into `dist`. Neither command publishes the website.

For a command-line debug APK on this machine:

```powershell
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
Push-Location android
.\gradlew.bat assembleDebug --console=plain
Pop-Location
```

Expected APK: `android/app/build/outputs/apk/debug/app-debug.apk`. This is a development build, not a signed Play release. Copied assets, build outputs, machine-specific SDK paths, and signing files are ignored by Git. The app bundles its frontend locally with HTTPS on the Capacitor origin; it does not embed the owner-private hosted website. Firebase authentication and rules still protect backend data. Device backup and cleartext traffic are disabled.

## First build verification — November 18, 2026

`npm run lint`, `npm run typecheck`, the website build, the Android frontend build, `npx cap doctor android`, and Gradle `assembleDebug` all passed. The first debug APK was generated successfully. Packaged identity and SDK versions were checked with the Android SDK tooling. Runtime testing on a device/emulator has not yet been performed.

## Remaining distribution work

Version `0.1.2-beta` switches Google selection to the plugin's alternate native Google Sign-In activity (`useCredentialManager: false`) after the Credential Manager attempt on the test Samsung stalled without a chooser. It displays the current sign-in stage and bounds account selection, Firebase credential exchange, and profile loading with actionable timeout errors. Timeout handling has two passing regression tests; timing out a promise does not cancel an underlying SDK operation. The APK was rebuilt and reinstalled, but successful end-to-end Google sign-in remains pending user confirmation. The alternate activity uses Google's older Sign-In SDK path and should be revisited before production in favor of a verified Credential Manager integration.

1. Verify installed-app email sign-in, registration, verification/password reset, session persistence, logout, Android back button, keyboard, and safe areas on a device/emulator.
2. Verify the native Google account chooser and Firebase session on the device. Version `0.1.1-beta` replaces the failing browser popup/redirect flow with `@capacitor-firebase/authentication`, passing the native Google ID token to Firebase's JavaScript SDK. Native Firebase sign-in is skipped so the existing JavaScript session remains the authority for Firestore and callable access. Android uses explicit IndexedDB persistence. The Android Firebase app and this machine's debug SHA-1 are registered; Play/release signing certificates still need registration before distribution. Bridge logging is disabled to keep authentication payloads out of debug logs.
3. Adapt external Stripe Checkout and payment return links for the app. Confirm backend origin validation and return routing. Review Google Play Billing requirements for the membership's digital benefits before enabling Android purchases. Payment flows are not Android-verified.
4. Validate photo picker/camera, consent signature, generated PDF viewing/download, and file upload permissions without requesting broad file access.
5. Add branded launcher/splash assets; the generated Android assets are placeholders.
6. Implement account deletion, privacy policy, Play Data safety disclosures, and retention handling. Review community-content moderation/reporting for party features.
7. Configure release signing outside the repository, increase version codes for subsequent uploads, build the release AAB, and run Play internal/closed testing. Complete developer account verification and any applicable testing requirement before production access.

Keep Stripe in test mode and use dummy identity/medical data during development. The Android scaffold and successful compilation alone do not establish store readiness or runtime feature compatibility. The first-step work does not charge the Google registration fee, create a listing, or distribute the APK.

References: [Capacitor setup](https://capacitorjs.com/docs/getting-started), [Android workflow](https://capacitorjs.com/docs/android), [Play payments policy](https://support.google.com/googleplay/android-developer/answer/10281818?hl=en).
