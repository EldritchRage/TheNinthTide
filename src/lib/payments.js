export function isSettledPayment(record) {
    return ["paid", "fulfilled", "partially_refunded", "refunded"].includes(record.paymentStatus || record.status);
}

export function retainedAmount(record) {
    if (!isSettledPayment(record)) return 0;
    if ((record.paymentStatus || record.status) === "refunded") return 0;
    if (Number.isFinite(record.netAmountPaid)) return Math.max(0, record.netAmountPaid);
    const gross = Number(record.amountPaid ?? record.amountTotal ?? record.amount ?? record.subtotal ?? record.serviceAmountCents) || 0;
    return Math.max(0, gross - (Number(record.amountRefunded) || 0));
}

export function paymentSummary(record) {
    const money = (amount) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount / 100);
    const refunded = Number(record.amountRefunded) || 0;
    const retained = retainedAmount(record);
    if (refunded > 0) return retained === 0 ? `Refunded ${money(refunded)}` : `Refunded ${money(refunded)} · Remaining ${money(retained)}`;
    const suffix = record.refundStatus === "pending" ? ` · Refund pending ${money(Number(record.amountRefundPending) || 0)}` : record.refundStatus === "failed" ? " · Refund failed" : "";
    return `Paid ${money(retained)}${suffix}`;
}
