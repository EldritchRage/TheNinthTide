// Purchase studio alerts + admin push, mirroring account-alert-service.js.
// Membership: one alert per paid Stripe invoice (membership_<invoiceId>), so
// the initial purchase and each monthly renewal alert once, while the paid
// Checkout session and first invoice for the same payment converge on the
// same doc. Merch: one alert per order (order_<orderId>). Webhook retries
// and overlapping events therefore produce exactly one alert and one push
// per payment/order.
function planLabel(amountCents, currency) {
    const amount = Number(amountCents) || 0;
    const dollars = amount % 100 === 0 ? String(amount / 100) : (amount / 100).toFixed(2);
    const code = String(currency || "usd").toLowerCase();
    return code === "usd" ? `$${dollars}/month` : `${dollars} ${code.toUpperCase()}/month`;
}

function moneyLabel(amountCents, currency) {
    const amount = (Number(amountCents) || 0) / 100;
    const code = String(currency || "usd").toLowerCase();
    return code === "usd" ? `$${amount.toFixed(2)}` : `${amount.toFixed(2)} ${code.toUpperCase()}`;
}

function sanitizeKey(value) {
    return String(value).replace(/[^A-Za-z0-9_-]/g, "_");
}

async function createAlertAndPush({ db, messaging, timestamp, alertId, fields, pushTitle, pushBody, route, retryOnly }) {
    const alert = db.doc(`studioAlerts/${alertId}`);
    // Webhook retry of an event processed before this alert existed (or
    // before this feature shipped): never create a retroactive alert, only
    // finish a pending push for an alert already created.
    if (retryOnly && !(await alert.get()).data()) return { skipped: true };
    try {
        await alert.create({ ...fields, createdAt: timestamp(), readBy: [], pushStatus: "pending" });
    } catch (error) {
        if (error.code !== 6 && error.code !== "already-exists") throw error;
    }
    // Claim the push so concurrent duplicate deliveries cannot buzz twice;
    // a claim older than two minutes is treated as abandoned.
    let claimed = false;
    await db.runTransaction(async (transaction) => {
        const data = (await transaction.get(alert)).data();
        if (!data || data.pushStatus === "sent") return;
        if (data.pushStatus === "sending" && Date.now() - (data.pushClaimMillis || 0) < 120000) return;
        transaction.set(alert, { pushStatus: "sending", pushClaimMillis: Date.now() }, { merge: true });
        claimed = true;
    });
    if (!claimed) return { duplicate: true };
    try {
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
                notification: { title: pushTitle, body: pushBody },
                data: { route, alertId },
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
            if (retry) throw new Error("Purchase notification delivery needs retry");
        }
        await alert.set({ pushStatus: "sent", pushSentAt: timestamp(), pushDeviceCount: devices.length }, { merge: true });
        return { pushed: true, devices: devices.length };
    } catch (error) {
        await alert.set({ pushStatus: "pending" }, { merge: true }).catch(() => {});
        throw error;
    }
}

function createMembershipNotifier(deps) {
    return async ({ uid, displayName, amountCents, currency, subscriptionId, invoiceId, checkoutType, kind = "initial", retryOnly = false }) => {
        const name = String(displayName || "A client").slice(0, 150);
        const plan = planLabel(amountCents, currency);
        const gifted = checkoutType === "membership_gift";
        const renewal = kind === "renewal";
        const title = renewal ? "Membership renewed" : gifted ? "Membership gift purchased" : "New membership";
        const preview = gifted ? `Gifted ${plan} membership` : `${plan} membership`;
        const pushBody = renewal
            ? `${name}'s ${gifted ? "gifted " : ""}${plan} membership renewed.`
            : gifted ? `${name} received a gifted ${plan} membership.` : `${name} purchased a ${plan} membership.`;
        return createAlertAndPush({
            ...deps,
            alertId: `membership_${sanitizeKey(invoiceId || subscriptionId || uid)}`,
            fields: {
                type: renewal ? "membership_renewed" : "membership_purchased",
                title, accountId: uid, displayName: name, preview,
                amountCents: Number(amountCents) || null,
                currency: String(currency || "usd").toLowerCase(),
                planLabel: plan,
                stripeSubscriptionId: subscriptionId || null,
                stripeInvoiceId: invoiceId || null,
                checkoutType: checkoutType || "membership",
                kind,
            },
            pushTitle: renewal ? "Membership renewed" : gifted ? "New membership gift purchase" : "New membership purchase",
            pushBody,
            route: `/admin?tab=clients&client=${encodeURIComponent(uid)}`,
            retryOnly,
        });
    };
}

function createOrderNotifier(deps) {
    return async ({ uid, displayName, orderId, items, amountCents, currency, retryOnly = false }) => {
        const name = String(displayName || "A client").slice(0, 150);
        const summary = (Array.isArray(items) ? items : [])
            .map((item) => `${Number(item.quantity) || 1}x ${String(item.name || "Item").slice(0, 80)}`)
            .join(", ").slice(0, 200) || "Merch order";
        const total = moneyLabel(amountCents, currency);
        return createAlertAndPush({
            ...deps,
            alertId: `order_${sanitizeKey(orderId)}`,
            fields: {
                type: "merch_order_paid",
                title: "Merch order paid",
                accountId: uid, displayName: name,
                preview: `${summary} — ${total} total`,
                orderId,
                amountCents: Number(amountCents) || null,
                currency: String(currency || "usd").toLowerCase(),
            },
            pushTitle: "New merch order",
            pushBody: `${name} ordered ${summary} (${total}).`,
            route: "/admin?tab=commerce",
            retryOnly,
        });
    };
}
module.exports = { createMembershipNotifier, createOrderNotifier, planLabel, moneyLabel };
