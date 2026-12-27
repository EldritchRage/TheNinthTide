const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createAccountNotifier } = require("./account-alert-service");

function fixture(responses) {
    const records = new Map();
    const sent = [];
    const removed = [];
    const admins = [{ id: "admin", data: () => ({ role: "admin" }) }, { id: "banned", data: () => ({ role: "admin", banType: "permanent" }) }];
    const devices = ["admin", "client", "banned"].map((ownerId) => ({ data: () => ({ ownerId, token: `token-${ownerId}` }), ref: { delete: async () => removed.push(ownerId) } }));
    const db = {
        doc: (path) => ({
            create: async (data) => { if (records.has(path)) throw { code: 6 }; records.set(path, data); },
            get: async () => ({ data: () => records.get(path) }),
            set: async (data) => records.set(path, { ...records.get(path), ...data }),
        }),
        collection: (name) => name === "users" ? { where: () => ({ get: async () => ({ docs: admins }) }) } : { get: async () => ({ docs: devices }) },
    };
    const notify = createAccountNotifier({ db, timestamp: () => "server-time", messaging: { sendEachForMulticast: async (message) => { sent.push(message); return { responses: responses || [{ success: true }] }; } } });
    return { notify, records, sent, removed };
}

test("account alerts persist without exposing account details in push and only target active admins", async () => {
    const f = fixture();
    await f.notify({ uid: "new", email: "private@example.com", displayName: "Private Name" });
    assert.equal(f.records.get("studioAlerts/account_new").email, "private@example.com");
    assert.deepEqual(f.sent[0].tokens, ["token-admin"]);
    assert.ok(!JSON.stringify(f.sent).includes("private@example.com"));
    assert.ok(!JSON.stringify(f.sent).includes("Private Name"));
    await f.notify({ uid: "new", email: "private@example.com" });
    assert.equal(f.sent.length, 1);
    assert.equal(f.records.size, 1);
});

test("invalid push tokens are removed and transient delivery failures remain retryable", async () => {
    const invalid = fixture([{ success: false, error: { code: "messaging/registration-token-not-registered" } }]);
    await invalid.notify({ uid: "new" });
    assert.deepEqual(invalid.removed, ["admin"]);
    const transient = fixture([{ success: false, error: { code: "messaging/internal-error" } }]);
    await assert.rejects(transient.notify({ uid: "new" }), /retry/);
    assert.equal(transient.records.get("studioAlerts/account_new").pushStatus, "pending");
    assert.deepEqual(transient.removed, []);
});
