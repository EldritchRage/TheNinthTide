const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createMembershipNotifier, createOrderNotifier, planLabel, moneyLabel } = require("./purchase-alert-service");

function fixture(responses) {
    const records = new Map();
    const sent = [];
    const removed = [];
    const admins = [{ id: "admin", data: () => ({ role: "admin" }) }, { id: "banned", data: () => ({ role: "admin", banType: "permanent" }) }];
    const devices = ["admin", "client", "banned"].map((ownerId) => ({ data: () => ({ ownerId, token: `token-${ownerId}` }), ref: { delete: async () => removed.push(ownerId) } }));
    const db = {
        doc: (path) => ({
            path,
            create: async (data) => { if (records.has(path)) throw { code: 6 }; records.set(path, data); },
            get: async () => ({ data: () => records.get(path) }),
            set: async (data) => records.set(path, { ...records.get(path), ...data }),
        }),
        collection: (name) => name === "users" ? { where: () => ({ get: async () => ({ docs: admins }) }) } : { get: async () => ({ docs: devices }) },
        runTransaction: async (action) => action({
            get: async (ref) => ({ data: () => records.get(ref.path) }),
            set: (ref, data) => records.set(ref.path, { ...records.get(ref.path), ...data }),
        }),
    };
    const messaging = { sendEachForMulticast: async (message) => { sent.push(message); return { responses: responses || [{ success: true }] }; } };
    const notify = createMembershipNotifier({ db, timestamp: () => "server-time", messaging });
    const notifyOrder = createOrderNotifier({ db, timestamp: () => "server-time", messaging });
    return { notify, notifyOrder, records, sent, removed };
}

const purchase = { uid: "client1", displayName: "Casey Client", amountCents: 3000, currency: "usd", subscriptionId: "sub_123", invoiceId: "in_1", checkoutType: "membership" };

test("membership purchase alerts once per paid invoice, naming client and plan, routed to the profile", async () => {
    const f = fixture();
    await f.notify(purchase);
    const alert = f.records.get("studioAlerts/membership_in_1");
    assert.equal(alert.type, "membership_purchased");
    assert.equal(alert.accountId, "client1");
    assert.equal(alert.preview, "$30/month membership");
    assert.equal(alert.pushStatus, "sent");
    assert.deepEqual(f.sent[0].tokens, ["token-admin"]);
    assert.equal(f.sent[0].notification.body, "Casey Client purchased a $30/month membership.");
    assert.equal(f.sent[0].data.route, "/admin?tab=clients&client=client1");
    // Overlapping events / webhook retries for the same purchase: no second
    // alert, no second push.
    const again = await f.notify(purchase);
    assert.equal(again.duplicate, true);
    assert.equal(f.sent.length, 1);
    assert.equal(f.records.size, 1);
    // A renewal is a new paid invoice and alerts again, worded as a renewal.
    await f.notify({ ...purchase, invoiceId: "in_2", kind: "renewal" });
    assert.equal(f.sent.length, 2);
    assert.equal(f.records.size, 2);
    assert.equal(f.records.get("studioAlerts/membership_in_2").type, "membership_renewed");
    assert.equal(f.records.get("studioAlerts/membership_in_2").title, "Membership renewed");
    assert.equal(f.sent[1].notification.body, "Casey Client's $30/month membership renewed.");
});

test("gift purchases are labelled as gifts; plan labels format amounts", async () => {
    const f = fixture();
    await f.notify({ ...purchase, checkoutType: "membership_gift" });
    assert.equal(f.records.get("studioAlerts/membership_in_1").title, "Membership gift purchased");
    assert.equal(f.sent[0].notification.body, "Casey Client received a gifted $30/month membership.");
    assert.equal(planLabel(3000, "usd"), "$30/month");
    assert.equal(planLabel(2950, "usd"), "$29.50/month");
    assert.equal(planLabel(3000, "eur"), "30 EUR/month");
});

test("invalid push tokens are removed and transient failures stay retryable", async () => {
    const invalid = fixture([{ success: false, error: { code: "messaging/registration-token-not-registered" } }]);
    await invalid.notify(purchase);
    assert.deepEqual(invalid.removed, ["admin"]);
    const transient = fixture([{ success: false, error: { code: "messaging/internal-error" } }]);
    await assert.rejects(transient.notify(purchase), /retry/);
    assert.equal(transient.records.get("studioAlerts/membership_in_1").pushStatus, "pending");
    assert.deepEqual(transient.removed, []);
});

test("merch order alerts once per order with items, total, and commerce route", async () => {
    const f = fixture();
    const order = { uid: "client1", displayName: "Casey Client", orderId: "order1", items: [{ name: "Shirt", quantity: 2 }, { name: "Sticker", quantity: 1 }], amountCents: 5500, currency: "usd" };
    await f.notifyOrder(order);
    const alert = f.records.get("studioAlerts/order_order1");
    assert.equal(alert.type, "merch_order_paid");
    assert.equal(alert.preview, "2x Shirt, 1x Sticker — $55.00 total");
    assert.equal(f.sent[0].notification.body, "Casey Client ordered 2x Shirt, 1x Sticker ($55.00).");
    assert.equal(f.sent[0].data.route, "/admin?tab=commerce");
    const again = await f.notifyOrder(order);
    assert.equal(again.duplicate, true);
    assert.equal(f.sent.length, 1);
    assert.equal(moneyLabel(0, "usd"), "$0.00");
});
