# Stripe payment verification — November 18, 2026

Account: Drowned God Studio, `acct_1TwxucDPdXX2Znir`.
Firebase project: `the-ninth-tide-app`.
Run: `payment-e2e-2026-11-18-6ee2e326`.

The deployed Stripe key and Stripe Balance API both confirmed test mode before any payment was attempted. No live key or real payment instrument was used. The existing integration uses this account's test environment; live configuration was not changed.

## Results

| Scenario | Result |
| --- | --- |
| Appointment payment, $5 test charge | Checkout complete/paid, webhook receipt present, Firebase appointment payment status paid |
| Merchandise, two $1 test items | Checkout complete/paid, webhook receipt present, Firebase order paid |
| Personal $30/month test membership | Checkout complete/paid, webhook receipt present, Firebase membership active |
| Gift $30/month test membership | Checkout complete/paid, webhook receipt present, recipient Firebase membership active |
| Declined test card | Stripe returned `card_declined` / `generic_decline`; payment remained `requires_payment_method` |
| Billing portal | Deployed callable created a portal session |
| Existing subscription | Membership callable redirected to the billing portal instead of offering another subscription |
| Cancelled Tattoo Party | Deployed callable correctly rejected a contribution with `FAILED_PRECONDITION`; current event settings were preserved |
| Cancellation of both test subscriptions | Stripe cancellation completed; both Firebase memberships became `canceled` through webhooks |

## Method and evidence

`functions/scripts/payment-e2e.cjs` creates clearly labeled fixture accounts/documents and calls the actual deployed Firebase callable endpoints with Firebase client ID tokens. Payments were completed through Stripe-hosted Checkout using Stripe's standard test Visa. Verification read the resulting Checkout Session and Firestore state and confirmed real Stripe webhook event receipts. No paid status or membership activation was manually inserted into Firebase.

The first test used a localhost return URL before the local preview server was started. That return page was unavailable; the payment and webhook still completed successfully. Subsequent Checkout returns had the local preview available. Complete signed-in frontend navigation and return-page messaging were not exercised by this run.

Machine-readable evidence: `output/payment-e2e-2026-11-18.json`.
Receipt screenshot: `output/payment-test-receipt-2026-11-18.jpg`.

## Cleanup and limits

Both test subscriptions were cancelled, both test Firebase accounts were disabled, and the test merchandise record was marked out of stock and archived. Clearly labeled test profiles, appointment/order records, Stripe test transactions, and webhook receipts remain as evidence. Credentials were held in memory and were not written into the evidence files.

A successful party contribution is still untested because the studio's current event is cancelled. This run also did not test delayed bank-payment settlement, renewal-cycle failure/recovery, refunds, disputes, or live payments. Tax/shipping charge calculation was not validated; collecting a shipping address does not establish shipping or tax rates. Passing these tests does not imply those remaining workflows are implemented or launch-ready.
