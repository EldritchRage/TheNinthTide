// Client-message studio alert + admin push, mirroring account-alert-service.js.
// Collapse: one alert doc per client (message_{ownerId}); bursts update the
// unread alert and skip re-buzzing if pushed within the collapse window.
const COLLAPSE_WINDOW_MS = 10 * 60 * 1000;

function createMessageNotifier({ db, messaging, timestamp }) {
    return async ({ messageId, ownerId, displayName, body, createdMillis }) => {
        const alertId = `message_${ownerId}`;
        const alert = db.doc(`studioAlerts/${alertId}`);
        const preview = String(body || "").trim().slice(0, 120);
        const name = String(displayName || "App client").slice(0, 150);

        let shouldPush = true;
        await db.runTransaction(async (transaction) => {
            const existing = await transaction.get(alert);
            const data = existing.exists ? existing.data() : null;
            const unread = data && !(data.readBy || []).length;
            const recentlyPushed = data && createdMillis - (data.lastPushAtMillis || 0) < COLLAPSE_WINDOW_MS;
            if (unread && recentlyPushed) shouldPush = false;
            transaction.set(alert, {
                type: "client_message", title: "New client message", accountId: ownerId,
                displayName: name, preview, lastMessageId: messageId,
                messageCount: unread ? (data.messageCount || 1) + 1 : 1,
                updatedAt: timestamp(), updatedAtMillis: createdMillis,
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
                notification: { title: `New message from ${name}`, body: preview || "Open Messages to read it." },
                data: { route: "/messages", alertId },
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
            if (retry) throw new Error("Message notification delivery needs retry");
        }
        await alert.set({ pushStatus: "sent", pushSentAt: timestamp(), lastPushAtMillis: createdMillis, pushDeviceCount: devices.length }, { merge: true });
        return { pushed: true, devices: devices.length };
    };
}
module.exports = { createMessageNotifier };
