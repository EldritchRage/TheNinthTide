const { DateTime } = require("luxon");

const DEFAULT_POLICY = { timeZone: "America/Chicago", blockedWindows: [], bufferMinutes: 0, familyCalendarRequired: false };
const STALE_WARN_MS = 15 * 60000;
const STALE_REJECT_MS = 24 * 3600000;
function formatCalendarAge(ageMillis) {
    const minutes = Math.max(0, Math.round(Number(ageMillis) / 60000));
    if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"}`;
    const hours = Math.floor(minutes / 60), rest = minutes % 60;
    return rest ? `${hours} hour${hours === 1 ? "" : "s"} ${rest} minute${rest === 1 ? "" : "s"}` : `${hours} hour${hours === 1 ? "" : "s"}`;
}
const clock = (value) => typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
function validatePolicy(input) {
    if (!input || !DateTime.now().setZone(input.timeZone).isValid) throw new Error("Choose a valid scheduling time zone.");
    if (!Number.isInteger(input.bufferMinutes) || input.bufferMinutes < 0 || input.bufferMinutes > 240) throw new Error("Buffer must be 0–240 minutes.");
    if (!Array.isArray(input.blockedWindows) || input.blockedWindows.length > 30) throw new Error("Use at most 30 blocked windows.");
    const blockedWindows = input.blockedWindows.map((rule) => {
        if (!Array.isArray(rule.days) || !rule.days.length || rule.days.some((day) => !Number.isInteger(day) || day < 1 || day > 7) || !clock(rule.start) || !clock(rule.end) || rule.start === rule.end) throw new Error("Each blocked window needs days and different start/end times.");
        return { days: [...new Set(rule.days)], start: rule.start, end: rule.end };
    });
    return { timeZone: input.timeZone, bufferMinutes: input.bufferMinutes, familyCalendarRequired: input.familyCalendarRequired === true, blockedWindows };
}
function studioStart(date, time, zone) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "") || !clock(time)) throw new Error("Choose a valid date and time.");
    const start = DateTime.fromISO(`${date}T${time}`, { zone });
    if (!start.isValid || start.toFormat("yyyy-MM-dd'T'HH:mm") !== `${date}T${time}` || start.getPossibleOffsets().length !== 1) throw new Error("This local time is invalid or ambiguous because of daylight saving. Choose another time.");
    return start;
}
const overlaps = (a, b, c, d) => a < d && c < b;
function checkSchedule({ date, time, durationMinutes, policy = DEFAULT_POLICY, calendar, appointments = [], ignoreId, now = Date.now() }) {
    const checked = validatePolicy(policy);
    if (!Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 720) throw new Error("Duration must be 15–720 minutes.");
    const start = studioStart(date, time, checked.timeZone);
    const end = start.plus({ minutes: durationMinutes });
    const from = start.minus({ minutes: checked.bufferMinutes }).toMillis();
    const until = end.plus({ minutes: checked.bufferMinutes }).toMillis();
    const reasons = [], warnings = [];
    let calendarAgeMillis = null;
    if (start.toMillis() <= now) reasons.push("Choose a future appointment.");
    for (let day = start.minus({ days: 1 }).startOf("day"); day <= end.plus({ days: 1 }).startOf("day"); day = day.plus({ days: 1 })) {
        for (const block of checked.blockedWindows) {
            if (!block.days.includes(day.weekday)) continue;
            const blockedStart = DateTime.fromISO(`${day.toISODate()}T${block.start}`, { zone: checked.timeZone });
            let blockedEnd = DateTime.fromISO(`${day.toISODate()}T${block.end}`, { zone: checked.timeZone });
            if (block.end < block.start) blockedEnd = blockedEnd.plus({ days: 1 });
            const blockedFrom = Math.min(...blockedStart.getPossibleOffsets().map((candidate) => candidate.toMillis()));
            const blockedUntil = Math.max(...blockedEnd.getPossibleOffsets().map((candidate) => candidate.toMillis()));
            if (overlaps(from, until, blockedFrom, blockedUntil)) reasons.push("Conflicts with a blocked-time rule (including buffer).");
        }
    }
    if (checked.familyCalendarRequired) {
        if (!calendar || calendar.timeZone !== checked.timeZone || !Number.isFinite(calendar.syncedAtMillis) || calendar.syncedAtMillis > now + 60000 || from < calendar.windowStartMillis || until > calendar.windowEndMillis) {
            reasons.push("Refresh the selected family calendar on your phone before scheduling this time.");
        } else {
            calendarAgeMillis = now - calendar.syncedAtMillis;
            if (calendarAgeMillis > STALE_REJECT_MS) {
                reasons.push(`Family calendar snapshot is ${formatCalendarAge(calendarAgeMillis)} old (over 24 hours). Refresh the selected family calendar on your phone before scheduling this time.`);
            } else {
                // Warn-but-allow (Kyle, Dec 27 2026): stale 15m-24h proceeds; Kyle approves bookings and gets an alert. TK overlap still rejects at any age.
                if (calendarAgeMillis > STALE_WARN_MS) warnings.push(`Booked on calendar data ${formatCalendarAge(calendarAgeMillis)} old \u2014 verify no TK conflict.`);
                if ((calendar.blocks || []).some((block) => block.category === "tattoo" && overlaps(from, until, block.startMillis, block.endMillis))) reasons.push("Conflicts with a TK-marked family calendar event (including buffer). Only TK-marked events block bookings.");
            }
        }
    }
    for (const appointment of appointments) {
        if (appointment.id === ignoreId || !["available", "requested", "approved"].includes(appointment.status)) continue;
        try {
            const otherStart = studioStart(appointment.date, appointment.time, appointment.timeZone || DEFAULT_POLICY.timeZone);
            const otherHours = Number(appointment.estimated_hours);
            if (!Number.isFinite(otherHours) || otherHours <= 0 || otherHours > 12) throw new Error("Invalid existing duration");
            if (overlaps(from, until, otherStart.toMillis(), otherStart.plus({ hours: otherHours }).toMillis())) reasons.push("Conflicts with an existing appointment or opening (including buffer).");
        } catch { reasons.push("An existing appointment needs manual schedule review."); }
    }
    return { allowed: reasons.length === 0, reasons: [...new Set(reasons)], warnings: [...new Set(warnings)], calendarAgeMillis, calendarSyncedAtMillis: calendar?.syncedAtMillis ?? null, startMillis: start.toMillis(), endMillis: end.toMillis(), timeZone: checked.timeZone };
}
function reorderSuggestions(inventory, sessions, now = Date.now()) {
    const since = now - 30 * 86400000;
    return inventory.map((item) => {
        const quantity = Number(item.currentQuantity);
        const threshold = Number(item.reorderThreshold ?? item.minimumStockLevel ?? 0);
        const validStock = Number.isFinite(quantity) && quantity >= 0 && Number.isFinite(threshold) && threshold >= 0;
        const used = sessions.filter((session) => { const at = session.completedAt?.toMillis?.() ?? session.completedAtMillis; return Number.isFinite(at) && at >= since && at <= now; })
            .flatMap((session) => session.supplies || []).filter((usage) => usage.inventoryItemId === item.id)
            .reduce((total, usage) => total + (Number.isFinite(Number(usage.quantity)) && Number(usage.quantity) > 0 ? Number(usage.quantity) : 0), 0);
        return { id: item.id, name: item.name, quantity: validStock ? quantity : null, unit: item.unit || "units", low: validStock && quantity <= threshold, needsReview: !validStock,
            daysRemaining: validStock && used > 0 ? Math.floor(quantity / (used / 30)) : null, usedLast30Days: used };
    });
}
module.exports = { DEFAULT_POLICY, STALE_WARN_MS, STALE_REJECT_MS, formatCalendarAge, validatePolicy, studioStart, checkSchedule, reorderSuggestions };
