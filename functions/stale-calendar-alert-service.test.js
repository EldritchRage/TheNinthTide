const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createStaleCalendarNotifier } = require("./stale-calendar-alert-service");

function fixture() {
    const records = new Map(Object.entries({
        "users/admin": { role: "admin" },
        "adminPushTokens/device": { ownerId: "admin", token: "token-1" },
    }));
    const snap = (path) => ({ id: path.split("/").pop(), exists: records.has(path), data: () => records.get(path), ref: ref(path) });
    const ref = (path) => ({ path, id: path.split("/").pop(), get: async () => snap(path),
        set: async (data, options) => records.set(path, options?.merge ? { ...records.get(path), ...data } : data),
        delete: async () => records.delete(path) });
    const collection = (name, filters = []) => ({
        where: (field, op, value) => collection(name, [...filters, { field, value }]),
        get: async () => ({ docs: [...records.entries()].filter(([path, data]) => path.startsWith(name + "/") && filters.every(({ field, value }) => data[field] === value)).map(([path]) => snap(path)) }),
    });
    const db = { doc: ref, collection, runTransaction: async (action) => action({
        get: async (target) => snap(target.path),
        set: (target, data, options) => { records.set(target.path, options?.merge ? { ...records.get(target.path), ...data } : data); },
    }) };
    const sent = [];
    const messaging = { sendEachForMulticast: async (payload) => { sent.push(payload); return { responses: payload.tokens.map(() => ({ success: true })) }; } };
    return { records, sent, notify: createStaleCalendarNotifier({ db, messaging, timestamp: () => "server-time" }) };
}

test("stale booking creates collapsed alert + push; burst updates without re-buzzing", async () => {
    const f = fixture();
    const info = { kind: "Opening created", date: "2030-01-07", time: "12:00", appointmentId: "a1", calendarAgeMillis: 3600000, calendarSyncedAtMillis: 1000, nowMillis: 10000000 };
    const first = await f.notify(info);
    assert.equal(first.pushed, true);
    assert.equal(f.sent.length, 1);
    assert.match(f.sent[0].notification.body, /Booked on calendar data 1 hour old .* verify no orange conflict/);
    const alert = f.records.get("studioAlerts/stale_calendar");
    assert.equal(alert.type, "stale_calendar_booking");
    assert.equal(alert.bookingCount, 1);
    const second = await f.notify({ ...info, appointmentId: "a2", nowMillis: info.nowMillis + 60000 });
    assert.equal(second.collapsed, true);
    assert.equal(f.sent.length, 1);
    assert.equal(f.records.get("studioAlerts/stale_calendar").bookingCount, 2);
});
