const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { getFirestore, FieldValue, Timestamp } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { getMessaging } = require("firebase-admin/messaging");
const { createMessageNotifier } = require("./message-alert-service");
const { createStaleCalendarNotifier } = require("./stale-calendar-alert-service");
const { DEFAULT_POLICY, validatePolicy, studioStart, checkSchedule, reorderSuggestions } = require("./workflow-policy");
const db = getFirestore();
const options = { region: "us-central1", maxInstances: 3 };
const timestamp = () => FieldValue.serverTimestamp();
const text = (value, max = 5000) => String(value || "").trim().slice(0, max);
const stages = ["inquiry", "needs_quote", "needs_design", "awaiting_approval", "ready_to_schedule", "scheduled", "closed"];
const sources = ["app", "sms", "snapchat", "instagram", "gmail", "yahoo", "other"];
exports.getStudioCalendar = callable(async (data, actor) => {
    const { policy, calendar, appointments } = await db.runTransaction((transaction) => scheduleContext(transaction, data.date));
    const day = studioStart(data.date, "12:00", policy.timeZone).startOf("day");
    const start = day.toMillis(), end = day.plus({ days: 1 }).toMillis();
    const staff = ["admin", "artist"].includes(actor.profile.role);
    const events = [];
    const add = (from, until, title, detail = "", category = "unknown") => {
        if (until > start && from < end) events.push({ startMillis: Math.max(start, from), endMillis: Math.min(end, until), title: staff ? title : "Unavailable", detail: staff ? detail : "", category: staff ? category : "unavailable" });
    };
    const buffer = Number(policy.bufferMinutes || 0) * 60000;
    for (const block of calendar?.blocks || []) {
        const blocking = block.category === "tattoo"; // Kyle rule Dec 30 2026: only TK-marked events block; everything else is informational.
        if (!staff && !blocking) continue;
        const labels = { bill: "Bill due - does not block bookings", tattoo: "TK marker - blocks bookings", obligation_yellow: "Yellow - does not block bookings", obligation_blue: "Blue - does not block bookings", unknown: "FamilyWall event (no TK marker) - does not block bookings" };
        add(block.startMillis - (blocking ? buffer : 0), block.endMillis + (blocking ? buffer : 0), labels[block.category] || labels.unknown, "Private calendar event", block.category || "unknown");
    }
    for (const offset of [-1, 0]) {
        const date = day.plus({ days: offset });
        for (const rule of policy.blockedWindows || []) {
            if (!rule.days.includes(date.weekday)) continue;
            const from = studioStart(date.toISODate(), rule.start, policy.timeZone);
            let until = studioStart(date.toISODate(), rule.end, policy.timeZone);
            if (until <= from) until = until.plus({ days: 1 });
            add(from.toMillis() - buffer, until.toMillis() + buffer, "Blocked time", rule.label || "Scheduling rule");
        }
    }
    for (const appointment of appointments) {
        if (!["requested", "approved", "completed", "available"].includes(appointment.status)) continue;
        if (appointment.status === "available" && !staff) continue;
        const from = studioStart(appointment.date, appointment.time, appointment.timeZone || "America/Chicago").toMillis();
        add(from - buffer, from + Number(appointment.estimated_hours || 1) * 3600000 + buffer,
            `${appointment.status === "available" ? "Opening" : appointment.requested_by_name || "Appointment"} · ${appointment.status}`,
            [appointment.description, appointment.client_notes].filter(Boolean).join(" · "), appointment.status === "available" ? "opening" : "tattoo");
    }
    return { timeZone: policy.timeZone, events: events.sort((a, b) => a.startMillis - b.startMillis), syncedAtMillis: calendar?.syncedAtMillis || null, calendarAgeMillis: staff && calendar?.syncedAtMillis ? Date.now() - calendar.syncedAtMillis : null, calendarStale: !!(staff && calendar?.syncedAtMillis && Date.now() - calendar.syncedAtMillis > 15 * 60000),
        coverage: !policy.familyCalendarRequired || !!(calendar && calendar.windowStartMillis <= start && calendar.windowEndMillis >= end) };
}, null);
exports.captureStudioInquiry = onDocumentCreated({ document: "messages/{messageId}", region: "us-central1", maxInstances: 3 }, async (event) => {
    const message = event.data?.data();
    if (!message || message.direction !== "inbound" || !message.ownerId) return;
    const user = (await db.doc(`users/${message.ownerId}`).get()).data();
    const target = db.doc(`studioLeads/client_${message.ownerId}`);
    await db.runTransaction(async (transaction) => {
        const existing = await transaction.get(target);
        const createdMillis = event.data.createTime.toMillis();
        if (existing.exists && (existing.data().lastInboundAtMillis || 0) >= createdMillis) return;
        transaction.set(target, {
            ...(!existing.exists ? { clientId: message.ownerId, clientName: text(user?.displayName || message.senderName || "App client", 150), contact: text(user?.email, 300), source: "app", summary: text(message.body), stage: "inquiry", quoteCents: 0, specialConditions: "", conditionsReviewed: false, createdAt: timestamp() } : {}),
            lastInboundSummary: text(message.body), lastInboundAtMillis: createdMillis, needsFollowUp: true, updatedAt: timestamp(),
        }, { merge: true });
    });
    const notifyMessage = createMessageNotifier({ db, messaging: getMessaging(), timestamp });
    await notifyMessage({
        messageId: event.params.messageId, ownerId: message.ownerId,
        displayName: user?.displayName || message.senderName || "App client",
        body: message.body, createdMillis: event.data.createTime.toMillis(),
    });
});
async function account(request, roles) {
    if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
    const profile = (await db.doc(`users/${request.auth.uid}`).get()).data();
    if (!profile || profile.banType === "permanent" || (profile.banType === "temporary" && profile.bannedUntil?.toMillis?.() > Date.now()) || (roles && !roles.includes(profile.role))) throw new HttpsError("permission-denied", "This studio tool is not available for this account.");
    return { uid: request.auth.uid, profile };
}
function callable(handler, roles = ["admin"]) {
    return onCall(options, async (request) => {
        const actor = await account(request, roles);
        try { return await handler(request.data || {}, actor); }
        catch (error) { if (error instanceof HttpsError) throw error; throw new HttpsError("failed-precondition", error.message || "Unable to complete this action."); }
    });
}
const leadRef = (id) => { if (!/^[\w-]{1,150}$/.test(id || "")) throw new Error("Select a valid inquiry."); return db.doc(`studioLeads/${id}`); };

exports.saveStudioLead = callable(async (data, actor) => {
    const target = data.id ? leadRef(data.id) : db.collection("studioLeads").doc();
    const stage = stages.includes(data.stage) ? data.stage : "inquiry";
    const clientId = text(data.clientId, 150);
    if (clientId && (await db.doc(`users/${clientId}`).get()).data()?.role !== "client") throw new Error("Link a registered client account.");
    const quoteCents = Number(data.quoteCents || 0);
    if (!Number.isInteger(quoteCents) || quoteCents < 0 || quoteCents > 10000000) throw new Error("Enter a valid quote amount.");
    if (!text(data.clientName, 150) || !text(data.summary)) throw new Error("Add a client name and inquiry summary.");
    await db.runTransaction(async (transaction) => {
        const previous = await transaction.get(target);
        if (previous.exists && previous.data().stage === "scheduled") throw new Error("Manage the scheduled appointment in Appointments.");
        const relinking = previous.exists && previous.data().clientId !== clientId;
        if (["awaiting_approval", "ready_to_schedule", "scheduled"].includes(stage) && (!previous.exists || previous.data().stage !== stage || relinking)) throw new Error("Design approval and scheduling update those stages automatically.");
        const patch = {
            clientName: text(data.clientName, 150), clientId, contact: text(data.contact, 300), summary: text(data.summary),
            source: sources.includes(data.source) ? data.source : "other", stage, quoteCents,
            specialConditions: text(data.specialConditions, 2000), conditionsReviewed: data.conditionsReviewed === true,
            updatedAt: timestamp(), updatedBy: actor.uid,
        };
        // A relink cannot carry another client's approval forward.
        if (relinking) { patch.activeDesignId = null; patch.designApproved = false; }
        transaction.set(target, { ...patch, ...(!previous.exists ? { createdAt: timestamp(), createdBy: actor.uid } : {}) }, { merge: true });
    });
    return { id: target.id };
});

exports.getStudioSupplyReview = callable(async () => {
    const [inventory, sessions] = await Promise.all([
        db.collection("inventoryItems").get(),
        db.collection("tattooSessions").where("completedAt", ">=", Timestamp.fromMillis(Date.now() - 30 * 86400000)).get(),
    ]);
    return { items: reorderSuggestions(inventory.docs.map((item) => ({ id: item.id, ...item.data() })), sessions.docs.map((item) => item.data())) };
});

exports.saveStudioPolicy = callable(async (data, actor) => {
    const policy = validatePolicy(data);
    await db.doc("studioWorkflow/policy").set({ ...policy, updatedAt: timestamp(), updatedBy: actor.uid });
    return policy;
});

exports.syncStudioFamilyBusy = callable(async (data, actor) => {
    const now = Date.now();
    const start = Number(data.windowStartMillis);
    const end = Number(data.windowEndMillis);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > now || start < now - 2 * 86400000 || end < now + 86400000 || end - start > 93 * 86400000 || !Array.isArray(data.blocks) || data.blocks.length > 2000) throw new Error("Calendar sync range is invalid or too large.");
    const blocks = data.blocks.map((block) => {
        const from = Number(block.startMillis), until = Number(block.endMillis);
        if (!Number.isFinite(from) || !Number.isFinite(until) || until <= from || from >= end || until <= start) throw new Error("Calendar contains an invalid busy interval.");
        return { startMillis: Math.max(start, from), endMillis: Math.min(end, until), category: ["bill", "tattoo", "obligation_yellow", "obligation_blue"].includes(block.category) ? block.category : "unknown" };
    });
    await db.runTransaction(async (transaction) => {
        const policyRef = db.doc("studioWorkflow/policy");
        const policy = { ...DEFAULT_POLICY, ...(await transaction.get(policyRef)).data() };
        if (data.timeZone !== policy.timeZone) throw new Error("The scheduling time zone changed. Refresh and sync the calendar again.");
        transaction.set(db.doc("studioWorkflow/familyBusy"), { blocks, timeZone: policy.timeZone, windowStartMillis: start, windowEndMillis: end, syncedAtMillis: now, syncedAt: timestamp(), syncedBy: actor.uid });
        transaction.set(policyRef, { familyCalendarRequired: true }, { merge: true });
    });
    return { count: blocks.length, syncedAtMillis: now };
});

async function scheduleContext(transaction, date) {
    const policySnapshot = await transaction.get(db.doc("studioWorkflow/policy"));
    const policy = { ...DEFAULT_POLICY, ...policySnapshot.data() };
    const middle = studioStart(date, "12:00", policy.timeZone);
    const days = [middle.minus({ days: 1 }).toISODate(), date, middle.plus({ days: 1 }).toISODate()];
    const calendar = await transaction.get(db.doc("studioWorkflow/familyBusy"));
    const appointments = await transaction.get(db.collection("appointments").where("date", "in", days));
    await transaction.get(db.doc("studioWorkflow/scheduleLock"));
    return { policy, calendar: calendar.data(), appointments: appointments.docs.map((item) => ({ id: item.id, ...item.data() })) };
}
async function notifyIfStaleCalendar(check, info) {
    if (!check?.warnings?.length) return null;
    try {
        return await createStaleCalendarNotifier({ db, messaging: getMessaging(), timestamp })({
            ...info, calendarAgeMillis: check.calendarAgeMillis, calendarSyncedAtMillis: check.calendarSyncedAtMillis,
        });
    } catch (error) { console.error("Stale-calendar alert failed", error); return null; }
}
exports.checkStudioSlot = callable(async (data) => db.runTransaction(async (transaction) =>
    checkSchedule({ ...await scheduleContext(transaction, data.date), date: data.date, time: data.time, durationMinutes: Number(data.durationMinutes), ignoreId: data.appointmentId })
));

exports.saveStudioOpening = callable(async (data, actor) => {
    const target = data.id ? db.doc(`appointments/${text(data.id, 150)}`) : db.collection("appointments").doc();
    let check, kind = "Opening created";
    await db.runTransaction(async (transaction) => {
        const old = await transaction.get(target);
        if (data.id && (!old.exists || old.data().status !== "available")) throw new Error("Only available openings can be edited.");
        if (old.exists) kind = "Opening updated";
        const durationMinutes = Math.round(Number(data.estimated_hours) * 60);
        check = checkSchedule({ ...await scheduleContext(transaction, data.date), date: data.date, time: data.time, durationMinutes, ignoreId: target.id });
        if (!check.allowed) throw new Error(check.reasons.join(" "));
        if (!["everyone", "members_only", "existing_clients"].includes(data.audience)) throw new Error("Choose a valid audience.");
        transaction.set(target, { date: data.date, time: data.time, estimated_hours: durationMinutes / 60, timeZone: check.timeZone,
            description: text(data.description, 2000), audience: data.audience, updatedAt: timestamp(),
            ...(!old.exists ? { status: "available", ownerId: actor.uid, createdAt: timestamp() } : {}) }, { merge: true });
        transaction.set(db.doc("studioWorkflow/scheduleLock"), { updatedAt: timestamp() });
    });
    await notifyIfStaleCalendar(check, { kind, date: data.date, time: data.time, appointmentId: target.id });
    return { id: target.id, warnings: check.warnings, calendarAgeMillis: check.calendarAgeMillis };
}, ["admin", "artist"]);

exports.approveStudioAppointment = callable(async (data) => {
    const target = db.doc(`appointments/${text(data.appointmentId, 150)}`);
    let check, slot = {};
    await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(target);
        const appointment = snapshot.data();
        if (!appointment || appointment.status !== "requested") throw new Error("This appointment is not awaiting approval.");
        slot = { date: appointment.date, time: appointment.time, estimated_hours: appointment.estimated_hours, clientName: appointment.requested_by_name || "" };
        check = checkSchedule({ ...await scheduleContext(transaction, appointment.date), date: appointment.date, time: appointment.time,
            durationMinutes: Math.round(Number(appointment.estimated_hours) * 60), ignoreId: target.id });
        if (!check.allowed) throw new Error(check.reasons.join(" "));
        transaction.update(target, { status: "approved", timeZone: check.timeZone, updatedAt: timestamp() });
        transaction.set(db.doc("studioWorkflow/scheduleLock"), { updatedAt: timestamp() });
    });
    await notifyIfStaleCalendar(check, { kind: "Appointment approved", ...slot, appointmentId: target.id });
    return { approved: true, appointmentId: target.id, ...slot, warnings: check.warnings, calendarAgeMillis: check.calendarAgeMillis };
}, ["admin", "artist"]);

exports.sendStudioDesign = callable(async (data, actor) => {
    const target = leadRef(data.leadId);
    const design = db.collection("designApprovals").doc();
    const lead = (await target.get()).data();
    const path = text(data.storagePath, 600);
    if (!lead?.clientId || !path.startsWith(`designs/${lead.clientId}/`) || path.includes("..")) throw new Error("Link a client and upload a design for that client first.");
    const [metadata] = await getStorage().bucket().file(path).getMetadata();
    if (!["image/jpeg", "image/png", "image/webp"].includes(metadata.contentType) || Number(metadata.size) > 8 * 1024 * 1024) throw new Error("Use a JPG, PNG, or WebP design under 8 MB.");
    await db.runTransaction(async (transaction) => {
        const latest = (await transaction.get(target)).data();
        if (!latest || latest.clientId !== lead.clientId || latest.stage === "scheduled") throw new Error("The inquiry changed. Refresh and try again.");
        const version = (Number(latest.designVersion) || 0) + 1;
        transaction.create(design, { clientId: lead.clientId, leadId: target.id, version, storagePath: path, status: "pending", createdAt: timestamp(), createdBy: actor.uid });
        transaction.create(db.collection("messages").doc(), { ownerId: lead.clientId, senderId: actor.uid, senderName: actor.profile.displayName || "Studio",
            direction: "outbound", type: "design_approval", designApprovalId: design.id, body: text(data.message, 2000) || `Please review design version ${version}.`,
            read: true, readByStudio: true, readByClient: false, createdAt: timestamp(), updatedAt: timestamp() });
        transaction.update(target, { activeDesignId: design.id, designVersion: version, designApproved: false, stage: "awaiting_approval", updatedAt: timestamp() });
    });
    return { id: design.id };
});

exports.respondStudioDesign = callable(async (data, actor) => {
    if (!["approved", "changes_requested"].includes(data.response)) throw new Error("Choose approve or request changes.");
    const design = db.doc(`designApprovals/${text(data.designId, 150)}`);
    await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(design);
        const record = snapshot.data();
        if (!record || record.clientId !== actor.uid) throw new HttpsError("permission-denied", "This design belongs to another client.");
        const target = leadRef(record.leadId);
        const lead = (await transaction.get(target)).data();
        bookedClientName = lead?.clientName || "";
        if (lead?.activeDesignId !== design.id || lead?.clientId !== actor.uid) throw new Error("A newer design is available. Review the newest version.");
        if (record.status !== "pending") {
            if (record.status === data.response) return;
            throw new Error("This version already has a response. Ask the studio for a new version.");
        }
        transaction.update(design, { status: data.response, responseNote: text(data.note, 2000), respondedAt: timestamp(), respondedBy: actor.uid });
        transaction.update(target, { designApproved: data.response === "approved", stage: data.response === "approved" ? "ready_to_schedule" : "needs_design", updatedAt: timestamp() });
    });
    return { status: data.response };
}, null);

exports.scheduleStudioLead = callable(async (data, actor) => {
    const target = leadRef(data.leadId);
    const appointment = db.collection("appointments").doc();
    let check, bookedClientName = "";
    await db.runTransaction(async (transaction) => {
        const lead = (await transaction.get(target)).data();
        if (!lead || lead.stage !== "ready_to_schedule" || !lead.clientId || !lead.activeDesignId) throw new Error("A linked client must approve the current design before scheduling.");
        const design = (await transaction.get(db.doc(`designApprovals/${lead.activeDesignId}`))).data();
        const client = (await transaction.get(db.doc(`users/${lead.clientId}`))).data();
        if (!client || client.banType === "permanent" || (client.banType === "temporary" && client.bannedUntil?.toMillis?.() > Date.now())) throw new Error("The client account is unavailable.");
        if (design?.status !== "approved" || design?.clientId !== lead.clientId || design?.leadId !== target.id) throw new Error("The current design has not been approved by this client.");
        if (!Number.isInteger(lead.quoteCents) || lead.quoteCents < 50) throw new Error("Set the studio quote before scheduling.");
        if (lead.specialConditions && !lead.conditionsReviewed) throw new Error("Review the special conditions before scheduling.");
        check = checkSchedule({ ...await scheduleContext(transaction, data.date), date: data.date, time: data.time, durationMinutes: Number(data.durationMinutes) });
        if (!check.allowed) throw new Error(check.reasons.join(" "));
        transaction.create(appointment, { ownerId: lead.clientId, requested_by_name: lead.clientName, date: data.date, time: data.time, timeZone: check.timeZone,
            estimated_hours: Number(data.durationMinutes) / 60, status: "approved", audience: "everyone", studioLeadId: target.id, designApprovalId: lead.activeDesignId,
            serviceAmountCents: lead.quoteCents, paymentStatus: "payment_due", description: lead.summary, createdAt: timestamp(), updatedAt: timestamp(), approvedBy: actor.uid });
        transaction.update(target, { stage: "scheduled", appointmentId: appointment.id, updatedAt: timestamp() });
        transaction.set(db.doc("studioWorkflow/scheduleLock"), { updatedAt: timestamp() });
    });
    await notifyIfStaleCalendar(check, { kind: "Appointment booked", date: data.date, time: data.time, appointmentId: appointment.id });
    return { appointmentId: appointment.id, date: data.date, time: data.time, estimated_hours: Number(data.durationMinutes) / 60, clientName: bookedClientName, warnings: check.warnings, calendarAgeMillis: check.calendarAgeMillis };
});
