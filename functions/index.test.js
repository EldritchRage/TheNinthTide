const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const Stripe = require("stripe");

// Run the actual handlers with isolated persistence and Stripe transport.
// Signature verification uses the real Stripe SDK; no requests leave this suite.
function fixture() {
    const records = new Map(Object.entries({
        "users/client": { role: "client", displayName: "Casey Client", stripeCustomerId: "cus_client" },
        "adminPushTokens/admin-device": { ownerId: "admin", token: "token-admin" },
        "users/artist": { role: "artist" },
        "users/admin": { role: "admin" },
        "users/banned": { role: "client", banType: "permanent" },
        "users/temporary": { role: "client", banType: "temporary", bannedUntil: { toMillis: () => Date.now() + 3600000 } },
        "users/expired": { role: "client", banType: "temporary", bannedUntil: { toMillis: () => Date.now() - 3600000 } },
        "appointments/appointment": { ownerId: "client", status: "approved", serviceAmountCents: 25000 },
        "products/shirt": { name: "Shirt", price: 25, stripePriceId: "price_shirt" },
        "commerce/membership": { stripePriceId: "price_membership", priceCents: 3000 },
        "memberships/client": { ownerId: "client", status: "active" },
        "orders/order": { ownerId: "client", status: "checkout_pending", stripeCheckoutSessionId: "cs_payment", items: [{ name: "Shirt", quantity: 2 }] },
        "partyContributions/contribution": { ownerId: "client", status: "checkout_pending", stripeCheckoutSessionId: "cs_payment" },
        "consentForms/signed": { ownerId: "client", appointmentId: "appointment", status: "signed", signedSnapshotSha256: "snapshot-hash" },
        "consentForms/draft": { ownerId: "client", appointmentId: "appointment", status: "draft" },
    }));
    let counter = 0;
    let queue = Promise.resolve();
    const snapshot = (path) => ({ exists: records.has(path), data: () => records.get(path), ref: doc(path) });
    const doc = (path) => ({
        path, id: path.split("/").at(-1),
        get: async () => snapshot(path),
        set: async (data, options) => records.set(path, options?.merge ? { ...records.get(path), ...data } : data),
        update: async (data) => { assert.ok(records.has(path)); records.set(path, { ...records.get(path), ...data }); },
        create: async (data) => { if (records.has(path)) throw { code: 6 }; records.set(path, data); },
        delete: async () => records.delete(path),
    });
    const db = {
        doc,
        collection: (name) => {
            const filters = [];
            const query = {
                doc: () => doc(`${name}/generated-${++counter}`),
                where: (field, _operator, value) => { filters.push([field, value]); return query; },
                limit: () => query,
                get: async () => {
                    const docs = [...records].filter(([path, value]) => path.startsWith(`${name}/`) && filters.every(([field, expected]) => value[field] === expected))
                        .map(([path]) => ({ ...snapshot(path), id: path.split("/").at(-1), ref: doc(path) }));
                    return { docs, empty: docs.length === 0 };
                },
            };
            return query;
        },
        runTransaction: (action) => {
            const result = queue.then(async () => {
                const pending = [];
                const value = await action({
                    get: async (ref) => snapshot(ref.path),
                    update: (ref, data) => pending.push(() => ref.update(data)),
                    set: (ref, data, options) => pending.push(() => ref.set(data, options)),
                    create: (ref, data) => { assert.ok(!records.has(ref.path)); pending.push(() => ref.set(data)); },
                });
                for (const write of pending) await write();
                return value;
            });
            queue = result.catch(() => {});
            return result;
        },
    };
    const secret = "unit-test-webhook-secret";
    const realStripe = new Stripe("unit-test-key");
    const created = [];
    const sentPushes = [];
    const refundRows = [];
    const charge = { id: "ch_payment", payment_intent: "pi_payment", paid: true, amount: 25000, amount_captured: 25000, currency: "usd" };
    const stripe = {
        webhooks: realStripe.webhooks,
        charges: { retrieve: async () => ({ ...charge }) },
        refunds: { list: async () => ({ data: refundRows.map((item) => ({ ...item })), has_more: false }) },
        customers: { retrieve: async (id) => ({ id }), create: async () => ({ id: "cus_created" }) },
        prices: { retrieve: async () => ({ active: true }) },
        checkout: { sessions: {
            create: async (params) => { created.push(params); return { id: "cs_payment", url: "https://checkout.stripe.com/test" }; },
            retrieve: async () => ({ id: "cs_previous", status: "open" }),
            expire: async () => ({}),
            list: async () => ({ data: [], has_more: false }),
        } },
        subscriptions: { list: async () => ({ data: [] }), retrieve: async (id) => ({ id, status: "active", customer: "cus_client", metadata: { firebaseUid: "client" }, items: { data: [] } }) },
        billingPortal: { sessions: { create: async () => ({ url: "https://billing.stripe.com/test" }) } },
    };
    class HttpsError extends Error { constructor(code, message) { super(message); this.code = code; } }
    const modules = {
        "firebase-functions/v2/https": { onCall: (_config, handler) => handler, onRequest: (_config, handler) => handler, HttpsError },
        "firebase-functions/params": { defineSecret: () => ({ value: () => secret }) },
        "firebase-admin/app": { initializeApp() {} },
        "firebase-admin/firestore": { getFirestore: () => db, FieldValue: { serverTimestamp: () => "server-time" }, Timestamp: { fromMillis: (value) => value, fromDate: (value) => value } },
        "firebase-admin/storage": { getStorage: () => ({}) },
        "firebase-admin/auth": { getAuth: () => ({ deleteUser: async () => {} }) },
        "firebase-admin/messaging": { getMessaging: () => ({ sendEachForMulticast: async (message) => { sentPushes.push(message); return { responses: message.tokens.map(() => ({ success: true })) }; } }) },
        "./purchase-alert-service": require("./purchase-alert-service"),
        stripe: function () { return stripe; },
        "node:crypto": require("node:crypto"),
        "./refunds": require("./refunds"),
        "./account-alerts": {},
        "./workflow": {},
    };
    const handlers = {};
    runInNewContext(readFileSync(`${__dirname}/index.js`, "utf8"), { exports: handlers, require: (name) => { assert.ok(modules[name], name); return modules[name]; }, console, URL });
    const call = (uid, data = {}) => ({ auth: { uid, token: { email: `${uid}@example.com` } }, data });
    const webhook = async (event, valid = true) => {
        const payload = JSON.stringify({ created: 100, ...event });
        const response = { statusCode: 200, status(value) { this.statusCode = value; return this; }, send(value) { this.body = value; return this; }, json(value) { this.body = value; return this; } };
        await handlers.stripeWebhook({ method: "POST", rawBody: Buffer.from(payload), headers: { "stripe-signature": valid ? realStripe.webhooks.generateTestHeaderString({ payload, secret }) : "invalid" } }, response);
        return response;
    };
    const event = (type, checkoutType = "merch", extra = {}) => ({
        id: `evt_${++counter}`, type,
        data: { object: { id: "cs_payment", payment_status: "paid", amount_total: 25000, customer: "cus_client", payment_intent: "pi_payment", metadata: { firebaseUid: "client", checkoutType, orderId: "order", appointmentId: "appointment", contributionId: "contribution" }, ...extra } },
    });
    return { records, handlers, call, webhook, event, created, stripe, refundRows, charge, sentPushes };
}

test("refunds synchronize cumulative partial and full totals for all one-time flows", async () => {
    for (const [path, field] of [["orders/order", "status"], ["appointments/appointment", "paymentStatus"], ["partyContributions/contribution", "status"]]) {
        const f = fixture();
        Object.assign(f.records.get(path), { stripePaymentIntentId: "pi_payment", [field]: "paid" });
        f.refundRows.push({ id: "re_partial", amount: 500, status: "succeeded" });
        const event = { id: "evt_refund", type: "charge.refunded", data: { object: { id: "ch_payment" } } };
        await Promise.all([f.webhook(event), f.webhook(event)]);
        assert.equal(f.records.get(path)[field], "partially_refunded");
        assert.equal(f.records.get(path).amountRefunded, 500);
        assert.equal(f.records.get(path).netAmountPaid, 24500);
        f.refundRows.push({ id: "re_remaining", amount: 24500, status: "succeeded" });
        await f.webhook({ ...event, id: "evt_refund_full" });
        assert.equal(f.records.get(path)[field], "refunded");
        assert.equal(f.records.get(path).amountRefunded, 25000);
        assert.equal(f.records.get(path).netAmountPaid, 0);
        await f.webhook(f.event("checkout.session.completed"));
        assert.equal(f.records.get(path)[field], "refunded");
    }
});

test("pending and failed refunds do not reduce successfully retained funds", async () => {
    const f = fixture();
    Object.assign(f.records.get("orders/order"), { stripePaymentIntentId: "pi_payment", status: "paid" });
    f.refundRows.push({ id: "re_pending", amount: 500, status: "pending" });
    await f.webhook({ id: "evt_pending", type: "refund.created", data: { object: { id: "re_pending", charge: "ch_payment" } } });
    assert.equal(f.records.get("orders/order").status, "paid");
    assert.equal(f.records.get("orders/order").amountRefunded, 0);
    assert.equal(f.records.get("orders/order").amountRefundPending, 500);
    f.refundRows[0].status = "failed";
    await f.webhook({ id: "evt_failed", type: "refund.failed", data: { object: { id: "re_pending", charge: "ch_payment" } } });
    assert.equal(f.records.get("orders/order").refundStatus, "failed");
    assert.equal(f.records.get("orders/order").amountRefundPending, 0);
    assert.equal(f.records.get("orders/order").netAmountPaid, 25000);
    f.refundRows[0].status = "succeeded";
    await f.webhook({ id: "evt_succeeded", type: "refund.updated", data: { object: { id: "re_pending", charge: "ch_payment" } } });
    assert.equal(f.records.get("orders/order").status, "partially_refunded");
});

test("refunds arriving before Checkout completion resolve through the stored Checkout ID", async () => {
    const f = fixture();
    delete f.records.get("partyContributions/contribution").stripeCheckoutSessionId;
    f.stripe.checkout.sessions.list = async () => ({ data: [{ id: "cs_payment" }] });
    f.refundRows.push({ id: "re_full", amount: 25000, status: "succeeded" });
    await f.webhook({ id: "evt_early_refund", type: "charge.refunded", data: { object: { id: "ch_payment" } } });
    assert.equal(f.records.get("orders/order").status, "refunded");
    assert.equal(f.records.get("orders/order").stripePaymentIntentId, "pi_payment");
    await f.webhook(f.event("checkout.session.completed"));
    assert.equal(f.records.get("orders/order").status, "refunded");
});

test("refunds preserve fulfillment and archived test state, ignore unrelated charges, and cannot regress totals", async () => {
    const f = fixture();
    await f.webhook({ id: "evt_unrelated", type: "charge.refunded", data: { object: { id: "ch_payment" } } });
    assert.equal(f.records.get("orders/order").status, "checkout_pending");
    Object.assign(f.records.get("orders/order"), { stripePaymentIntentId: "pi_payment", status: "fulfilled" });
    Object.assign(f.records.get("partyContributions/contribution"), { stripePaymentIntentId: "pi_payment", status: "test_archived" });
    f.refundRows.push({ id: "re_partial", amount: 500, status: "succeeded" });
    await f.webhook({ id: "evt_partial", type: "charge.refunded", data: { object: { id: "ch_payment" } } });
    assert.equal(f.records.get("orders/order").fulfillmentStatus, "fulfilled");
    assert.equal(f.records.get("partyContributions/contribution").status, "test_archived");
    f.refundRows[0].amount = 100;
    await f.webhook({ id: "evt_stale", type: "charge.refunded", data: { object: { id: "ch_payment" } } });
    assert.equal(f.records.get("orders/order").amountRefunded, 500);
});

test("refunded services cannot accidentally start another Checkout payment", async () => {
    const f = fixture();
    for (const paymentStatus of ["refunded", "partially_refunded"]) {
        f.records.get("appointments/appointment").paymentStatus = paymentStatus;
        await assert.rejects(f.handlers.createServiceCheckout(f.call("client", { appointmentId: "appointment", origin: "http://localhost:5173" })), { code: "already-exists" });
    }
});

test("suspended credentials cannot call payment, portal, consent, or staff functions; expired bans can", async () => {
    const f = fixture();
    for (const uid of ["banned", "temporary"]) {
        for (const name of ["createMerchCheckout", "createServiceCheckout", "createPartyContributionCheckout", "createMembershipCheckout", "createGiftMembershipCheckout", "createCustomerPortal", "finalizeConsent", "reviewConsent", "setClientBan"]) {
            await assert.rejects(f.handlers[name](f.call(uid)), { code: "permission-denied" });
        }
    }
    await f.handlers.createCustomerPortal(f.call("expired", { origin: "http://localhost:5173" }));
    assert.equal(f.created.length, 0);
});

test("service checkout trusts the studio price and rejects other owners, paid services, and unsafe redirects", async () => {
    const f = fixture();
    await f.handlers.createServiceCheckout(f.call("client", { appointmentId: "appointment", amount: 1, origin: "http://localhost:5173" }));
    assert.equal(f.created[0].line_items[0].price_data.unit_amount, 25000);
    assert.equal(f.created[0].metadata.appointmentId, "appointment");
    await assert.rejects(f.handlers.createServiceCheckout(f.call("expired", { appointmentId: "appointment" })), { code: "permission-denied" });
    f.records.get("appointments/appointment").paymentStatus = "paid";
    await assert.rejects(f.handlers.createServiceCheckout(f.call("client", { appointmentId: "appointment" })), { code: "already-exists" });
    await assert.rejects(f.handlers.createCustomerPortal(f.call("client", { origin: "https://attacker.example" })), { code: "invalid-argument" });
});

test("merch checkout uses catalog prices and validates whole quantities", async () => {
    const f = fixture();
    await f.handlers.createMerchCheckout(f.call("client", { items: [{ productId: "shirt", quantity: 2, price: 0.01 }], origin: "http://localhost:5173" }));
    assert.equal(f.created[0].line_items[0].price, "price_shirt");
    assert.equal(f.records.get("orders/generated-1").subtotal, 5000);
    for (const quantity of [0, -1, 1.5, 21]) await assert.rejects(f.handlers.createMerchCheckout(f.call("client", { items: [{ productId: "shirt", quantity }], origin: "http://localhost:5173" })), { code: "invalid-argument" });
});

test("membership and gift checkout attach the correct entitlement owner; existing subscriptions use the portal", async () => {
    const f = fixture();
    f.records.set("users/recipient", { role: "client", email: "recipient@example.com" });
    await f.handlers.createMembershipCheckout(f.call("client", { origin: "http://localhost:5173" }));
    assert.equal(f.created[0].subscription_data.metadata.firebaseUid, "client");
    await f.handlers.createGiftMembershipCheckout(f.call("client", { recipientEmail: "recipient@example.com", origin: "http://localhost:5173" }));
    assert.equal(f.created[1].subscription_data.metadata.firebaseUid, "recipient");
    assert.equal(f.created[1].subscription_data.metadata.giftedByUid, "client");
    f.stripe.subscriptions.list = async () => ({ data: [{ status: "active" }] });
    assert.equal((await f.handlers.createMembershipCheckout(f.call("client", { origin: "http://localhost:5173" }))).existingSubscription, true);
    assert.equal(f.created.length, 2);
});

test("party contributions require active membership and honor the amount range", async () => {
    const f = fixture();
    await f.handlers.createPartyContributionCheckout(f.call("client", { amount: 15, origin: "http://localhost:5173" }));
    assert.equal(f.created[0].line_items[0].price_data.unit_amount, 1500);
    await assert.rejects(f.handlers.createPartyContributionCheckout(f.call("expired", { amount: 15 })), { code: "permission-denied" });
    await assert.rejects(f.handlers.createPartyContributionCheckout(f.call("client", { amount: 451 })), { code: "invalid-argument" });
});

test("signed Stripe webhooks settle all payment types and reject forged signatures", async () => {
    const f = fixture();
    assert.equal((await f.webhook(f.event("checkout.session.completed"), false)).statusCode, 400);
    assert.equal(f.records.get("orders/order").status, "checkout_pending");
    for (const [type, path, field] of [["merch", "orders/order", "status"], ["service", "appointments/appointment", "paymentStatus"], ["party_contribution", "partyContributions/contribution", "status"]]) {
        await f.webhook(f.event("checkout.session.completed", type));
        assert.equal(f.records.get(path)[field], "paid");
    }
});

test("delayed payment success and failure settle correctly without downgrading fulfilled orders", async () => {
    const f = fixture();
    await f.webhook(f.event("checkout.session.completed", "merch", { payment_status: "unpaid" }));
    assert.equal(f.records.get("orders/order").status, "processing");
    await f.webhook(f.event("checkout.session.async_payment_succeeded"));
    assert.equal(f.records.get("orders/order").status, "paid");
    f.records.get("orders/order").status = "fulfilled";
    await f.webhook(f.event("checkout.session.expired"));
    assert.equal(f.records.get("orders/order").status, "fulfilled");
    await f.webhook(f.event("checkout.session.async_payment_failed", "party_contribution", { payment_status: "unpaid" }));
    assert.equal(f.records.get("partyContributions/contribution").status, "payment_failed");
    await f.webhook(f.event("checkout.session.completed", "party_contribution", { payment_status: "unpaid" }));
    assert.equal(f.records.get("partyContributions/contribution").status, "payment_failed");
});

test("replayed and concurrent duplicate deliveries apply once and stale sessions cannot overwrite newer attempts", async () => {
    const f = fixture();
    const event = f.event("checkout.session.completed");
    const responses = await Promise.all([f.webhook(event), f.webhook(event)]);
    assert.equal(responses.filter((response) => response.body.duplicate).length, 1);
    const stale = f.event("checkout.session.expired", "service", { id: "cs_stale" });
    f.records.get("appointments/appointment").stripeCheckoutSessionId = "cs_new";
    await f.webhook(stale);
    assert.equal(f.records.get("appointments/appointment").paymentStatus, undefined);
});

test("invoice events use the current API subscription path and current subscription state", async () => {
    const f = fixture();
    f.stripe.subscriptions.retrieve = async (id) => ({ id, status: "past_due", customer: "cus_client", metadata: { firebaseUid: "client" }, items: { data: [] } });
    await f.webhook({ id: "evt_invoice", type: "invoice.payment_failed", data: { object: { parent: { subscription_details: { subscription: "sub_client" } } } } });
    assert.equal(f.records.get("memberships/client").status, "past_due");
    f.stripe.subscriptions.retrieve = async (id) => ({ id, status: "active", customer: "cus_client", metadata: { firebaseUid: "client" }, items: { data: [] } });
    await f.webhook({ id: "evt_recovered", created: 101, type: "invoice.paid", data: { object: { parent: { subscription_details: { subscription: "sub_client" } } } } });
    assert.equal(f.records.get("memberships/client").status, "active");
});

test("staff consent review is signed separately, immutable, and unavailable to clients or unsigned drafts", async () => {
    const f = fixture();
    const data = { consentId: "signed", artistSignature: "Studio Artist", identityVerified: true };
    await assert.rejects(f.handlers.reviewConsent(f.call("client", data)), { code: "permission-denied" });
    await assert.rejects(f.handlers.reviewConsent(f.call("artist", { ...data, identityVerified: false })), { code: "invalid-argument" });
    await assert.rejects(f.handlers.reviewConsent(f.call("artist", { ...data, consentId: "draft" })), { code: "failed-precondition" });
    const original = JSON.stringify(f.records.get("consentForms/signed"));
    await f.handlers.reviewConsent(f.call("artist", data));
    assert.equal(f.records.get("consentReviews/signed").reviewerId, "artist");
    assert.equal(JSON.stringify(f.records.get("consentForms/signed")), original);
    await assert.rejects(f.handlers.reviewConsent(f.call("artist", data)), { code: "already-exists" });
});

test("paid membership purchase alerts the studio exactly once across checkout and first invoice", async () => {
    const f = fixture();
    const checkout = f.event("checkout.session.completed", "membership", {
        amount_total: 3000, subscription: "sub_client", invoice: "in_first",
        metadata: { firebaseUid: "client", checkoutType: "membership" },
    });
    await f.webhook(checkout);
    const alert = f.records.get("studioAlerts/membership_in_first");
    assert.equal(alert.type, "membership_purchased");
    assert.equal(alert.accountId, "client");
    assert.equal(alert.preview, "$30/month membership");
    assert.equal(alert.pushStatus, "sent");
    assert.equal(f.sentPushes.length, 1);
    assert.equal(f.sentPushes[0].notification.body, "Casey Client purchased a $30/month membership.");
    assert.equal(f.sentPushes[0].data.route, "/admin?tab=clients&client=client");
    // Same purchase reported again by the first invoice and by a webhook
    // retry of the checkout event: still one alert, one push.
    await f.webhook({ id: "evt_first_invoice", type: "invoice.paid", data: { object: { id: "in_first", billing_reason: "subscription_create", amount_paid: 3000, currency: "usd", parent: { subscription_details: { subscription: "sub_client" } } } } });
    await f.webhook(checkout);
    assert.equal(f.sentPushes.length, 1);
    assert.equal([...f.records.keys()].filter((path) => path.startsWith("studioAlerts/")).length, 1);
});

test("unpaid checkout and free studio gifts do not alert as purchases", async () => {
    const f = fixture();
    await f.webhook(f.event("checkout.session.completed", "membership", {
        amount_total: 3000, subscription: "sub_unpaid", payment_status: "unpaid",
        metadata: { firebaseUid: "client", checkoutType: "membership" },
    }));
    f.records.set("users/admin", { role: "admin" });
    await f.handlers.adminGiftMembership(f.call("admin", { uid: "client" }));
    assert.equal(f.records.get("memberships/client").source, "studio_gift");
    assert.equal([...f.records.keys()].filter((path) => path.startsWith("studioAlerts/")).length, 0);
    assert.equal(f.sentPushes.length, 0);
});

test("membership renewal invoice alerts once, worded as a renewal", async () => {
    const f = fixture();
    const renewal = { id: "evt_renewal", type: "invoice.paid", data: { object: { id: "in_renewal", billing_reason: "subscription_cycle", amount_paid: 3000, currency: "usd", parent: { subscription_details: { subscription: "sub_client" } } } } };
    await f.webhook(renewal);
    await f.webhook(renewal);
    const alert = f.records.get("studioAlerts/membership_in_renewal");
    assert.equal(alert.type, "membership_renewed");
    assert.equal(alert.title, "Membership renewed");
    assert.equal(f.sentPushes.length, 1);
    assert.equal(f.sentPushes[0].notification.body, "Casey Client's $30/month membership renewed.");
    assert.equal(f.sentPushes[0].data.route, "/admin?tab=clients&client=client");
});

test("paid merch order alerts once with items and total, routed to commerce", async () => {
    const f = fixture();
    const checkout = f.event("checkout.session.completed", "merch", { amount_total: 5000 });
    await f.webhook(checkout);
    await f.webhook(checkout);
    const alert = f.records.get("studioAlerts/order_order");
    assert.equal(alert.type, "merch_order_paid");
    assert.equal(alert.preview, "2x Shirt — $50.00 total");
    assert.equal(f.sentPushes.length, 1);
    assert.equal(f.sentPushes[0].notification.body, "Casey Client ordered 2x Shirt ($50.00).");
    assert.equal(f.sentPushes[0].data.route, "/admin?tab=commerce");
});
