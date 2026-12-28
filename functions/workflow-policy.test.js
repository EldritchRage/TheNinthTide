const { test } = require("node:test");
const assert = require("node:assert/strict");
const { DateTime } = require("luxon");
const { DEFAULT_POLICY, validatePolicy, studioStart, checkSchedule, reorderSuggestions } = require("./workflow-policy");
const proposed = { date: "2030-01-07", time: "12:00", durationMinutes: 60, now: 0 };

test("blocked-time rules include buffers, overnight periods, and exact boundary behavior", () => {
    const policy = { ...DEFAULT_POLICY, blockedWindows: [{ days: [1], start: "12:00", end: "13:00" }] };
    assert.equal(checkSchedule({ ...proposed, policy }).allowed, false);
    assert.equal(checkSchedule({ ...proposed, time: "11:00", policy }).allowed, true);
    assert.equal(checkSchedule({ ...proposed, time: "11:00", policy: { ...policy, bufferMinutes: 1 } }).allowed, false);
    const overnight = { ...DEFAULT_POLICY, blockedWindows: [{ days: [1], start: "22:00", end: "06:00" }] };
    assert.equal(checkSchedule({ ...proposed, date: "2030-01-08", time: "05:00", policy: overnight }).allowed, false);
    assert.equal(checkSchedule({ ...proposed, date: "2030-01-08", time: "06:00", policy: overnight }).allowed, true);
});
test("invalid rules and DST gaps/ambiguities fail closed", () => {
    assert.throws(() => validatePolicy({ ...DEFAULT_POLICY, bufferMinutes: -1 }));
    assert.throws(() => validatePolicy({ ...DEFAULT_POLICY, timeZone: "Unknown/Zone" }));
    assert.throws(() => studioStart("2030-03-10", "02:30", "America/Chicago"), /daylight saving/);
    assert.throws(() => studioStart("2030-11-03", "01:30", "America/Chicago"), /daylight saving/);
    assert.equal(studioStart("2030-01-07", "12:00", "America/Chicago").offset, -360);
});
test("family protection warn-but-allows stale snapshots up to 24h, rejects older, and busy overlaps", () => {
    const start = studioStart(proposed.date, proposed.time, "America/Chicago").toMillis();
    const now = start - 86400000;
    const policy = { ...DEFAULT_POLICY, familyCalendarRequired: true };
    const calendar = { timeZone: "America/Chicago", syncedAtMillis: now, windowStartMillis: now, windowEndMillis: start + 86400000, blocks: [] };
    const fresh = checkSchedule({ ...proposed, now, policy, calendar });
    assert.equal(fresh.allowed, true); assert.deepEqual(fresh.warnings, []);
    const stale = checkSchedule({ ...proposed, now, policy, calendar: { ...calendar, syncedAtMillis: now - 3600000 } });
    assert.equal(stale.allowed, true);
    assert.equal(stale.calendarAgeMillis, 3600000);
    assert.match(stale.warnings[0], /Booked on calendar data 1 hour old .* verify no orange conflict/);
    const tooStale = checkSchedule({ ...proposed, now, policy, calendar: { ...calendar, syncedAtMillis: now - 25 * 3600000 } });
    assert.equal(tooStale.allowed, false);
    assert.match(tooStale.reasons[0], /over 24 hours/);
    const staleOrange = checkSchedule({ ...proposed, now, policy, calendar: { ...calendar, syncedAtMillis: now - 3600000, blocks: [{ startMillis: start, endMillis: start + 3600000, category: "tattoo" }] } });
    assert.equal(staleOrange.allowed, false);
    assert.equal(checkSchedule({ ...proposed, now, policy, calendar: { ...calendar, windowEndMillis: start } }).allowed, false);
    assert.equal(checkSchedule({ ...proposed, now, policy, calendar: { ...calendar, blocks: [{ startMillis: start + 1800000, endMillis: start + 7200000, category: "tattoo" }] } }).allowed, false);
    assert.equal(checkSchedule({ ...proposed, now, policy, calendar: { ...calendar, blocks: [{ startMillis: start + 1800000, endMillis: start + 7200000, category: "unknown" }] } }).allowed, true);
});
test("existing reservations/openings block conflicts and malformed appointments require review", () => {
    const existing = { id: "first", date: proposed.date, time: "12:30", estimated_hours: 1, status: "requested" };
    assert.equal(checkSchedule({ ...proposed, appointments: [existing] }).allowed, false);
    assert.equal(checkSchedule({ ...proposed, appointments: [existing], ignoreId: "first" }).allowed, true);
    assert.equal(checkSchedule({ ...proposed, appointments: [{ ...existing, status: "cancelled" }] }).allowed, true);
    assert.equal(checkSchedule({ ...proposed, appointments: [{ ...existing, time: "broken" }] }).allowed, false);
});
test("supply forecasts use matching recent consumption and do not invent history", () => {
    const now = DateTime.fromISO("2030-01-07").toMillis();
    const result = reorderSuggestions([{ id: "needles", name: "Needles", currentQuantity: 10, reorderThreshold: 12 }, { id: "ink", currentQuantity: 5 }, { id: "invalid", currentQuantity: "bad" }], [
        { completedAtMillis: now - 86400000, supplies: [{ inventoryItemId: "needles", quantity: 30 }, { inventoryItemId: "ink", quantity: -20 }] },
        { completedAtMillis: now - 40 * 86400000, supplies: [{ inventoryItemId: "needles", quantity: 10000 }] },
    ], now);
    assert.equal(result[0].low, true); assert.equal(result[0].daysRemaining, 10);
    assert.equal(result[1].daysRemaining, null); assert.equal(result[2].needsReview, true);
});

test("only orange (tattoo category) blocks; bills, obligations, unknown, and missing colors never block", () => {
    const start = studioStart(proposed.date, proposed.time, "America/Chicago").toMillis();
    const now = start - 86400000;
    for (const category of ["bill", "tattoo", "obligation_yellow", "obligation_blue", "unknown", undefined]) {
        const calendar = { timeZone: "America/Chicago", syncedAtMillis: now, windowStartMillis: now, windowEndMillis: start + 86400000, blocks: [{ startMillis: start, endMillis: start + 3600000, category }] };
        assert.equal(checkSchedule({ ...proposed, now, policy: { ...DEFAULT_POLICY, familyCalendarRequired: true }, calendar }).allowed, category !== "tattoo");
    }
});
