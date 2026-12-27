# Refund synchronization fix — November 18, 2026

The Stripe/Firebase reconciliation failure found during payment verification is fixed in the backend and covered by regression and deployed test-mode checks.

## Behavior

- The webhook handles `charge.refunded`, `refund.created`, `refund.updated`, and `refund.failed`.
- Each delivery reads authoritative Stripe charge/refund data and maps the payment through stored PaymentIntent IDs. If Checkout completion has not yet stored the PaymentIntent, the handler resolves Stripe's Checkout Session and matches its stored ID. No client-supplied metadata is needed for this mapping.
- Successful partial/full refunds update `amountRefunded`, `netAmountPaid`, `refundStatus`, and the order/contribution status or appointment `paymentStatus`. Pending/failed refunds are recorded separately and do not subtract funds that have not actually been returned.
- Updates and webhook receipts commit in the same Firestore transaction. Duplicate deliveries cannot double-count refunds, and stale snapshots cannot decrease the known successful refund total.
- Fulfillment history is preserved. Archived test contributions remain archived. Refunded service payments are blocked from inadvertently starting another Checkout.
- Commerce volume and party pools use the retained balance. Client/admin appointment screens display refunds. Order fulfillment checks the latest payment state transactionally, preventing a stale screen from overwriting a full refund.

## Verification

Passed 15 backend regression tests, 2 payment-display/total tests, lint, typecheck, and production build. The build retains its existing large-bundle warning.

Deployed `stripeWebhook` and `createServiceCheckout`. Added the four refund events to the existing test-mode endpoint, preserving its previous subscriptions and URL. No live endpoint/key/payment was changed.

Three new $20 Stripe test payments were created with isolated fixture records in orders, appointments, and party contributions. Actual Stripe refund delivery—not synthetic events—produced:

| Stage | All three Firebase records |
| --- | --- |
| $5 partial refund | `partially_refunded`, amount refunded 500 cents, retained balance 1500 cents |
| Remaining $15 refunded | `refunded`, amount refunded 2000 cents, retained balance 0 |

All new test payments were fully refunded. Existing refunded merchandise and appointment test records were repaired by asking Stripe to resend their original refund events. The previously archived party test record received its correct refunded amount while remaining archived. Replaying both an older partial-refund event and the later full-refund event still produced the current full total.

Evidence: `output/refund-fix-verification-2026-11-18.json`.

## Scope

This fixes refund reconciliation and display. It does not add a staff refund-initiation UI or introduce a membership refund/entitlement policy. Membership subscription status remains governed by the subscription webhook path. Actual delayed bank settlement remains untested because US bank debit is unavailable on the configured account. Frontend verification includes build/static checks and monetary-total tests; a full signed-in browser walkthrough was not performed during this fix.
