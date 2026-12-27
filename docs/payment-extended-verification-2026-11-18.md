# Extended payment verification — November 18, 2026

Stripe account: Drowned God Studio (`acct_1TwxucDPdXX2Znir`).
Firebase project: `the-ninth-tide-app`.
Run: `payment-e2e-2026-11-18-63377d72`.
All payments, refunds, subscriptions, and time simulations used Stripe test mode. No live funds moved.

## Event and contribution

Created **TEST ONLY — payment verification event**, record `partySettings/payment-e2e-2026-11-18-63377d72-event`, and temporarily activated it through the application's existing global party settings. The previous cancelled studio settings were preserved in a separate record. This is the existing single-event hub, not a new multi-event scheduling feature.

A $5 contribution created through the deployed `createPartyContributionCheckout` callable was completed in hosted Stripe Checkout. Stripe marked it paid, the real webhook receipt was stored, and Firebase marked the contribution paid. The first attempt had collided with test-clock advancement; Stripe rejected modifications with HTTP 429. Waiting until the clock was ready and retrying succeeded.

After testing, the test event was marked cancelled/completed and the previous studio settings were restored. The two test contribution records (one paid, one abandoned after the 429) were explicitly marked `test_archived` so they no longer contribute to the shared pool total. Their pre-cleanup status and Stripe test receipts remain as evidence.

## Renewals, failed renewal, and recovery — passed

A test-clock customer and subscription used the application's existing $30 monthly membership price and normal Firebase ownership metadata. The initial purchase flow itself had already passed hosted Checkout testing in the preceding run.

1. Initial subscription: Stripe active, invoice paid, Firebase membership active.
2. Advance one billing cycle plus the invoice-finalization window: renewal invoice paid $30; membership remained active.
3. Attach a Stripe test card that fails customer charges and advance another cycle: invoice open/unpaid, Stripe subscription `past_due`, Firebase membership `past_due`.
4. Restore the successful test payment method and pay the outstanding invoice: invoice paid $30; Stripe and Firebase membership returned to active.
5. Cancel the test subscription during cleanup: Firebase membership became cancelled through the normal webhook path.

## Delayed payments — simulations passed; real settlement not tested

The current account payment configuration reports US bank debit unavailable/off, and the deployed Checkout sessions offer card, Klarna, Link, Cash App, and Amazon Pay. No default payment settings were changed to enable a new method.

Explicitly synthetic, correctly signed webhook events were sent to the actual deployed webhook using isolated, test-owned appointment records:

- Unpaid `checkout.session.completed` → Firebase `processing` with no paid amount.
- `checkout.session.async_payment_succeeded` → Firebase `paid`, amount paid 500 cents.
- Separate unpaid completion followed by `checkout.session.async_payment_failed` → Firebase `payment_failed` with no paid amount.

All handler transitions passed. The event IDs and fixture records clearly identify them as simulations. These results do not prove actual ACH authorization, verification, or settlement.

## Refunds — Stripe passed; application reconciliation failed

Test refunds were performed only on test transactions from the two verification runs:

| Flow | Stripe result | Firebase result before cleanup |
| --- | --- | --- |
| Merchandise: $1 partial refund on a $2 order | Succeeded | Still paid; no refunded amount |
| Merchandise: refund remaining $1 | Fully refunded, 200 cents | Still paid; no refunded amount |
| Appointment: refund $5 | Fully refunded, 500 cents | Still paid; no refunded amount |
| Party contribution: refund $5 | Fully refunded, 500 cents | Still paid; no refunded amount |

Root cause by configuration/code inspection: the webhook endpoint is not subscribed to `charge.refunded`, and the deployed handler has no refund reconciliation branch. Therefore the app cannot reliably display refund state or reduce its party pool for externally issued refunds. Marking the test contributions archived was cleanup, not a successful refund synchronization result.

Required follow-up implementation: consume refund lifecycle events, resolve the affected payment/application record, record cumulative refunded amounts and partial/full refund status, and update order/service/contribution displays and totals. Membership refund/entitlement policy and staff refund initiation require separate product decisions; these tests did not introduce those policies or UI.

## Cleanup and artifacts

The test subscription was cancelled, both new test Firebase users were disabled, the unused fixture product was archived/out of stock, the test event was closed, and the original party settings were restored. Labeled test records, cancelled test-clock objects, transactions, and receipts were retained for audit.

- Machine-readable results: `output/payment-extended-e2e-2026-11-18.json`
- Party refund receipt screenshot: `output/party-test-refund-2026-11-18.jpg`
- Reusable harness additions: `functions/scripts/payment-e2e.cjs`

These test results do not establish live-mode readiness or tax/shipping configuration. The failure documented above was subsequently fixed and retested; see [refund synchronization fix](refund-synchronization-fix-2026-11-18.md). This report preserves the original failure evidence.
