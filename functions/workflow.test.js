const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const { DEFAULT_POLICY } = require("./workflow-policy");

function fixture() {
    let nextId = 0, queue = Promise.resolve();
    const records = new Map(Object.entries({
        "users/admin": { role: "admin" }, "users/artist": { role: "artist" }, "users/client": { role: "client" }, "users/other": { role: "client" },
        "studioWorkflow/policy": DEFAULT_POLICY,
        "studioLeads/lead": { clientId: "client", clientName: "Test Client", summary: "Test design", quoteCents: 50000, stage: "needs_design", specialConditions: "", conditionsReviewed: false },
    }));
    const snap = (path) => ({ id: path.split("/").pop(), exists: records.has(path), data: () => records.get(path) });
    const ref = (path) => ({ path, id: path.split("/").pop(), get: async () => snap(path), set: async (data, options) => records.set(path, options?.merge ? { ...records.get(path), ...data } : data), update: async (data) => records.set(path, { ...records.get(path), ...data }) });
    const collection = (name, filters = []) => ({
        doc: (id) => ref(`${name}/${id || `generated${++nextId}`}`),
        where: (field, op, value) => collection(name, [...filters, { field, op, value }]),
        get: async () => ({ docs: [...records.entries()].filter(([path, data]) => path.startsWith(name + "/") && path.split("/").length === 2 && filters.every(({ field, op, value }) => op === "in" ? value.includes(data[field]) : data[field] === value)).map(([path]) => snap(path)) }),
    });
    const lockReads = [];
    const db = { doc: ref, collection, runTransaction: (action) => {
        const result = queue.then(async () => {
            const pending = [];
            const output = await action({
                get: async (target) => { if (target.path === "studioWorkflow/scheduleLock") lockReads.push(target.path); return target.path ? snap(target.path) : target.get(); },
                set: (target, data, options) => pending.push(() => target.set(data, options)),
                update: (target, data) => pending.push(() => target.update(data)),
                create: (target, data) => { assert.ok(!records.has(target.path)); pending.push(() => target.set(data)); },
            });
            for (const operation of pending) await operation();
            return output;
        });
        queue = result.catch(() => {}); return result;
    } };
    class HttpsError extends Error { constructor(code, message) { super(message); this.code = code; } }
    const modules = {
        "firebase-functions/v2/https": { onCall: (_options, handler) => handler, HttpsError },
        "firebase-functions/v2/firestore": { onDocumentCreated: (_options, handler) => handler },
        "firebase-admin/firestore": { getFirestore: () => db, FieldValue: { serverTimestamp: () => "server-time" }, Timestamp: { fromMillis: (value) => value } },
        "firebase-admin/storage": { getStorage: () => ({ bucket: () => ({ file: () => ({ getMetadata: async () => [{ contentType: "image/png", size: 1000 }] }) }) }) },
        "firebase-admin/messaging": { getMessaging: () => ({}) },
        "./message-alert-service": { createMessageNotifier: () => () => Promise.resolve() },
        "./stale-calendar-alert-service": { createStaleCalendarNotifier: () => async (info) => { records.set("studioAlerts/stale_calendar", info); } },
        "./workflow-policy": require("./workflow-policy"),
    };
    const handlers = {};
    runInNewContext(readFileSync(`${__dirname}/workflow.js`, "utf8"), { exports: handlers, require: (name) => { assert.ok(modules[name], name); return modules[name]; }, Date });
    const call = (name, uid, data) => handlers[name]({ auth: { uid }, data });
    const send = () => call("sendStudioDesign", "admin", { leadId: "lead", storagePath: "designs/client/asset/design.png" });
    return { handlers, records, call, send, lockReads };
}
test("studio workflow rejects clients/artists from admin tools and limits design response to its client", async () => {
    const f = fixture();
    for (const uid of ["client", "artist"]) await assert.rejects(f.call("saveStudioPolicy", uid, DEFAULT_POLICY), (error) => error.code === "permission-denied");
    const design = await f.send();
    await assert.rejects(f.call("respondStudioDesign", "other", { designId: design.id, response: "approved" }), (error) => error.code === "permission-denied");
    await f.call("respondStudioDesign", "client", { designId: design.id, response: "approved" });
    assert.equal(f.records.get("studioLeads/lead").stage, "ready_to_schedule");
    f.records.get("users/client").banType = "permanent";
    await assert.rejects(f.call("respondStudioDesign", "client", { designId: design.id, response: "approved" }), (error) => error.code === "permission-denied");
});
test("new design versions invalidate old approval and client relinks cannot carry approval forward", async () => {
    const f = fixture(); const first = await f.send();
    await f.call("respondStudioDesign", "client", { designId: first.id, response: "approved" });
    const second = await f.send();
    assert.equal(f.records.get(`designApprovals/${second.id}`).version, 2);
    await assert.rejects(f.call("respondStudioDesign", "client", { designId: first.id, response: "approved" }), /newer design/);
    assert.equal(f.records.get("studioLeads/lead").designApproved, false);
    await f.call("saveStudioLead", "admin", { id: "lead", clientId: "other", clientName: "Other", summary: "Different client", stage: "needs_design" });
    await assert.rejects(f.call("respondStudioDesign", "client", { designId: second.id, response: "approved" }), /newer design/);
});
test("booking requires a quote, current design approval, special-condition review, and serialized conflict checks", async () => {
    const f = fixture();
    const slot = { leadId: "lead", date: "2030-01-07", time: "12:00", durationMinutes: 120 };
    await assert.rejects(f.call("scheduleStudioLead", "admin", slot), /approve/);
    const first = await f.send(); await f.call("respondStudioDesign", "client", { designId: first.id, response: "approved" });
    f.records.get("studioLeads/lead").specialConditions = "Discuss placement";
    await assert.rejects(f.call("scheduleStudioLead", "admin", slot), /special conditions/);
    f.records.get("studioLeads/lead").conditionsReviewed = true;
    f.records.set("studioLeads/other", { ...f.records.get("studioLeads/lead"), activeDesignId: "otherDesign" });
    f.records.set("designApprovals/otherDesign", { status: "approved", clientId: "client", leadId: "other" });
    const results = await Promise.allSettled([f.call("scheduleStudioLead", "admin", slot), f.call("scheduleStudioLead", "admin", { ...slot, leadId: "other" })]);
    assert.equal(results.filter((item) => item.status === "fulfilled").length, 1);
    assert.equal([...f.records.keys()].filter((path) => path.startsWith("appointments/")).length, 1);
    assert.ok(f.lockReads.length >= 2);
    await assert.rejects(f.call("scheduleStudioLead", "admin", slot), /approve/);
});
test("manual opening creation and requested-appointment approval enforce the same blocked windows", async () => {
    const f = fixture();
    f.records.set("studioWorkflow/policy", { ...DEFAULT_POLICY, blockedWindows: [{ days: [1], start: "12:00", end: "15:00" }] });
    const slot = { date: "2030-01-07", time: "12:00", estimated_hours: 2, audience: "everyone" };
    await assert.rejects(f.call("saveStudioOpening", "artist", slot), /blocked/);
    f.records.set("appointments/request", { ...slot, status: "requested", ownerId: "client" });
    await assert.rejects(f.call("approveStudioAppointment", "artist", { appointmentId: "request" }), /blocked/);
});

test("inquiry capture uses the database creation time rather than a client-forged timestamp", async () => {
    const f = fixture();
    const event = (created, body) => ({
        params: { messageId: `message-${created}` },
        data: { data: () => ({ ownerId: "client", direction: "inbound", body, createdAt: { toMillis: () => 999999999999999 } }), createTime: { toMillis: () => created } },
    });
    await f.handlers.captureStudioInquiry(event(1000, "First inquiry"));
    await f.handlers.captureStudioInquiry(event(2000, "Latest inquiry"));
    await f.handlers.captureStudioInquiry(event(1500, "Older delivery"));
    assert.equal(f.records.get("studioLeads/client_client").lastInboundAtMillis, 2000);
    assert.equal(f.records.get("studioLeads/client_client").lastInboundSummary, "Latest inquiry");
});

 test("calendar exposes appointment details only to staff", async () => {
    const f = fixture();
    f.records.set("appointments/private", { date: "2030-01-07", time: "12:00", estimated_hours: 2, status: "approved", requested_by_name: "PRIVATE NAME", description: "PRIVATE DESIGN", client_notes: "PRIVATE NOTE" });
    f.records.set("studioWorkflow/familyBusy", { blocks: [{ startMillis: Date.parse("2030-01-07T15:00:00Z"), endMillis: Date.parse("2030-01-07T16:00:00Z") }] });
    const client = await f.call("getStudioCalendar", "client", { date: "2030-01-07" });
    assert.equal(client.events.length, 1); // unknown-color family block is informational, hidden from clients
    assert.ok(client.events.every((event) => event.title === "Unavailable" && event.detail === ""));
    assert.ok(!JSON.stringify(client).includes("PRIVATE"));
    const staff = await f.call("getStudioCalendar", "admin", { date: "2030-01-07" });
    assert.ok(JSON.stringify(staff).includes("PRIVATE DESIGN"));
    await assert.rejects(f.call("getStudioCalendar", "client", { date: "bad" }));
 });

test("only orange family blocks are visible to clients as Unavailable; other colors are staff-only and disclose no categories", async () => {
    const f = fixture();
    f.records.set("studioWorkflow/familyBusy", { blocks: ["bill", "tattoo", "obligation_yellow", "obligation_blue"].map((category) => ({ category, startMillis: Date.parse("2030-01-07T15:00:00Z"), endMillis: Date.parse("2030-01-07T16:00:00Z") })) });
    const client = await f.call("getStudioCalendar", "client", { date: "2030-01-07" });
    assert.equal(client.events.length, 1);
    assert.ok(client.events.every((event) => event.title === "Unavailable" && event.category === "unavailable"));
    const staff = await f.call("getStudioCalendar", "admin", { date: "2030-01-07" });
    assert.equal(staff.events.length, 4);
    assert.equal(staff.events.filter((event) => event.category === "bill").length, 1);
});

test("opening on 1h-stale calendar is allowed and creates stale alert; fresh creates none", async () => {
    const f = fixture();
    const now = Date.now();
    const start = Date.parse("2030-01-07T18:00:00Z");
    f.records.set("studioWorkflow/policy", { ...DEFAULT_POLICY, familyCalendarRequired: true });
    f.records.set("studioWorkflow/familyBusy", { timeZone: "America/Chicago", syncedAtMillis: now - 3600000, windowStartMillis: now - 86400000, windowEndMillis: start + 86400000, blocks: [] });
    const result = await f.call("saveStudioOpening", "admin", { date: "2030-01-07", time: "12:00", estimated_hours: 1, audience: "everyone" });
    assert.equal(result.warnings.length, 1);
    assert.ok(f.records.has("studioAlerts/stale_calendar"));
    assert.equal(f.records.get("studioAlerts/stale_calendar").kind, "Opening created");

    const g = fixture();
    g.records.set("studioWorkflow/policy", { ...DEFAULT_POLICY, familyCalendarRequired: true });
    g.records.set("studioWorkflow/familyBusy", { timeZone: "America/Chicago", syncedAtMillis: Date.now(), windowStartMillis: now - 86400000, windowEndMillis: start + 86400000, blocks: [] });
    const fresh = await g.call("saveStudioOpening", "admin", { date: "2030-01-07", time: "12:00", estimated_hours: 1, audience: "everyone" });
    assert.deepEqual(fresh.warnings, []);
    assert.ok(!g.records.has("studioAlerts/stale_calendar"));
});
