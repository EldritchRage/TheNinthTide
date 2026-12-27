function createAccountNotifier({ db, messaging, timestamp }) {
    return async (user) => {
        const alertId = `account_${user.uid}`;
        const alert = db.doc(`studioAlerts/${alertId}`);
        try {
            await alert.create({
                type: "account_created", title: "New account created", accountId: user.uid,
                displayName: user.displayName || "New client", email: user.email || "",
                createdAt: timestamp(), readBy: [], pushStatus: "pending",
            });
        } catch (error) {
            if (error.code !== 6 && error.code !== "already-exists") throw error;
        }
        if ((await alert.get()).data()?.pushStatus === "sent") return;
        const admins = await db.collection("users").where("role", "==", "admin").get();
        const eligible = new Set(admins.docs.filter((item) => {
            const data = item.data();
            return data.banType !== "permanent" && !(data.banType === "temporary" && data.bannedUntil?.toMillis?.() > Date.now());
        }).map((item) => item.id));
        const subscriptions = await db.collection("adminPushTokens").get();
        const devices = subscriptions.docs.filter((item) => eligible.has(item.data().ownerId) && item.data().token);
        // No registered devices yet: the in-app alert remains available.
        for (let start = 0; start < devices.length; start += 500) {
            const batch = devices.slice(start, start + 500);
            const result = await messaging.sendEachForMulticast({
                tokens: batch.map((item) => item.data().token),
                notification: { title: "New Ninth Tide account", body: "A new account was created. Open Studio alerts for details." },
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
            if (retry) throw new Error("Account notification delivery needs retry");
        }
        await alert.set({ pushStatus: "sent", pushSentAt: timestamp(), pushDeviceCount: devices.length }, { merge: true });
    };
}
module.exports = { createAccountNotifier };
