const targets = [
    { collection: "orders", statusField: "status", amountField: "amountTotal" },
    { collection: "appointments", statusField: "paymentStatus", amountField: "amountPaid" },
    { collection: "partyContributions", statusField: "status", amountField: "amountPaid" },
];

async function refundUpdates(stripe, db, event) {
    const object = event.data.object;
    const chargeId = event.type === "charge.refunded" ? object.id
        : typeof object.charge === "string" ? object.charge : object.charge?.id;
    if (!chargeId) return [];
    // Read authoritative totals, rather than adding the event amount (events may replay).
    const charge = await stripe.charges.retrieve(chargeId);
    const paymentIntentId = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
    if (!paymentIntentId || !charge.paid) return [];
    let refunded = 0, pending = 0, failed = false, after;
    while (true) {
        const page = await stripe.refunds.list({ charge: chargeId, limit: 100, ...(after ? { starting_after: after } : {}) });
        for (const refund of page.data) {
            if (refund.status === "succeeded") refunded += refund.amount;
            if (["pending", "requires_action"].includes(refund.status)) pending += refund.amount;
            if (refund.status === "failed") failed = true;
        }
        if (!page.has_more) break;
        if (!page.data.length) throw new Error("Invalid refund pagination");
        after = page.data[page.data.length - 1].id;
    }
    const matches = new Map();
    async function find(field, value) {
        for (const target of targets) {
            const snapshot = await db.collection(target.collection).where(field, "==", value).get();
            snapshot.docs.forEach((item) => matches.set(item.ref.path, { ...target, ref: item.ref }));
        }
    }
    // Map through stored first-class payment IDs; untrusted metadata is unnecessary.
    await find("stripePaymentIntentId", paymentIntentId);
    if (!matches.size) {
        // A refund can arrive before checkout.session.completed stores the PaymentIntent.
        const sessions = await stripe.checkout.sessions.list({ payment_intent: paymentIntentId, limit: 100 });
        for (const session of sessions.data) await find("stripeCheckoutSessionId", session.id);
    }
    return [...matches.values()].map((target) => ({
        ...target, paymentIntentId, chargeId, gross: charge.amount_captured ?? charge.amount,
        refunded, pending, failed, currency: charge.currency,
    }));
}

function refundPatch(current, update, timestamp) {
    // Successful refunds cannot regress when concurrent handlers fetched different snapshots.
    const gross = Number(update.gross) || 0;
    const refunded = Math.min(gross, Math.max(Number(current.amountRefunded) || 0, update.refunded));
    const stale = update.refunded < (Number(current.amountRefunded) || 0);
    const pending = refunded >= gross ? 0 : stale ? Number(current.amountRefundPending) || 0 : update.pending;
    const refundStatus = refunded >= gross ? "refunded" : pending > 0 ? "pending"
        : refunded > 0 ? "partially_refunded" : update.failed ? "failed" : "none";
    const paymentStatus = refunded >= gross ? "refunded" : refunded > 0 ? "partially_refunded"
        : current[update.statusField] === "fulfilled" ? "fulfilled" : "paid";
    const patch = {
        stripePaymentIntentId: update.paymentIntentId,
        stripeChargeId: update.chargeId,
        [update.amountField]: current[update.amountField] ?? gross,
        amountRefunded: refunded,
        amountRefundPending: pending,
        netAmountPaid: Math.max(0, gross - refunded),
        refundStatus,
        refundUpdatedAt: timestamp,
        updatedAt: timestamp,
    };
    if (current[update.statusField] !== "test_archived") patch[update.statusField] = paymentStatus;
    if (update.collection === "orders") patch.fulfillmentStatus = current.fulfillmentStatus || (current.status === "fulfilled" ? "fulfilled" : "unfulfilled");
    return patch;
}

module.exports = { refundUpdates, refundPatch };
