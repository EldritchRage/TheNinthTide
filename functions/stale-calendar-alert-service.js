// Stale family-calendar booking alert + admin push, mirroring message-alert-service.js.
// Collapse: one alert doc (stale_calendar); bursts update the unread alert and
// skip re-buzzing if pushed within the collapse window.
const { formatCalendarAge } = require("./workflow-policy");
const COLLAPSE_WINDOW_MS = 60 * 60 * 1000;

function createStaleCalendarNotifier({ db, messaging, timestamp }) {
    return async ({ kind, date, time, appointmentId, calendarAgeMillis, calendarSyncedAtMillis, nowMillis = Date.now() }) => {
        const alertId = "stale_calendar";
        const alert = db.doc(`studioAlerts/${alertId}`);
        const preview = `Booked on calendar data ${formatCalendarAge(calendarAgeMillis)} old \u2014 verify no orange conflict. ${kind || "Booking"} ${date || ""} ${time || ""}.`.trim().slice(0, 300);

        let shouldPush = true;
        await db.runTransaction(async (transaction) => {
            const existing = await transaction.get(alert);
            const data = existing.exists ? existing.data() : null;
            const unread = data && !(data.readBy || []).length;
            const recentlyPushed = data && nowMillis - (data.lastPushAtMillis || 0) < COLLAPSE_WINDOW_MS;
            if (unread && recentlyPushed) shouldPush = false;
            transaction.set(alert, {
                type: "stale_calendar_booking", title: "Booking on stale calendar data",
                preview, lastKind: kind || "Booking", lastDate: date || null, lastTime: time || null,
                lastAppointmentId: appointmentId || null,
                calendarAgeMillis, calendarSyncedAtMillis: calendarSyncedAtMillis ?? null,
                bookingCount: unread ? (data.bookingCount || 1) + 1 : 1,
                updatedAt: timestamp(), updatedAtMillis: nowMillis,
                ...(unread ? {} : { createdAt: timestamp(), readBy: [] }),
                pushStatus: shouldPush ? "pending" : (data?.pushStatus || "sent"),
            }, { merge: true });
        });
        if (!shouldPush) return { pushed: false, collapsed: true };

        const admins = await db.collection("users").where("role", "==", "admin").get();
        const eligible = new Set(admins.docs.filter((item) => {
            const data = item.data();
            return data.banType !== "permanent" && !(data.banType === "temporary" && data.bannedUntil?.toMillis?.() > Date.now());
        }).map((item) => item.id));
        const subscriptions = await db.collection("adminPushTokens").get();
        const devices = subscriptions.docs.filter((item) => eligible.has(item.data().ownerId) && item.data().token);
        for (let start = 0; start < devices.length; start += 500) {
            const batch = devices.slice(start, start + 500);
            const result = await messaging.sendEachForMulticast({
                tokens: batch.map((item) => item.data().token),
                notification: { title: "Booking on stale calendar data", body: preview },
                data: { route: "/studio-alerts", alertId },
                android: { priority: "high", collapseKey: alertId, notification: { channelId: "studio-accounts", tag: alertId } },
            });
            let retry = false;
            for (let index = 0; index < result.responses.length; index++) {
                const response = result.responses[index];
                if (response.success) continue;
                if (["messaging/registration-token-not-registered", "messaging/invalid-registration-token"].includes(response.error?.code)) {
                    await batch[index].ref.delete();
                } else retry = true;
            }
            if (retry) throw new Error("Stale-calendar notification delivery needs retry");
        }
        await alert.set({ pushStatus: "sent", pushSentAt: timestamp(), lastPushAtMillis: nowMillis, pushDeviceCount: devices.length }, { merge: true });
        return { pushed: true, devices: devices.length };
    };
}
module.exports = { createStaleCalendarNotifier };
