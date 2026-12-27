import { test } from "node:test";
import assert from "node:assert/strict";
import { retainedAmount, paymentSummary, isSettledPayment } from "../src/lib/payments.js";

test("party and order totals retain partial balances and exclude refunded or unpaid entries", () => {
    const payments = [
        { status: "paid", amountPaid: 1000 },
        { status: "partially_refunded", amountPaid: 1000, amountRefunded: 250 },
        { status: "refunded", amountPaid: 1000, amountRefunded: 1000 },
        { status: "checkout_pending", amount: 500 },
        { status: "test_archived", amountPaid: 500 },
    ];
    assert.equal(payments.reduce((sum, payment) => sum + retainedAmount(payment), 0), 1750);
    assert.equal(retainedAmount({ status: "paid", amountPaid: 0, amount: 500 }), 0);
    assert.equal(retainedAmount({ status: "refunded", amountTotal: 1000 }), 0);
    assert.equal(retainedAmount({ status: "partially_refunded", netAmountPaid: 0, amountTotal: 1000 }), 0);
});

test("appointment refund summaries display the refund without offering a new payment", () => {
    const partial = { paymentStatus: "partially_refunded", amountPaid: 1000, amountRefunded: 250 };
    assert.equal(isSettledPayment(partial), true);
    assert.equal(paymentSummary(partial), "Refunded $2.50 · Remaining $7.50");
    assert.equal(paymentSummary({ paymentStatus: "refunded", amountPaid: 500, amountRefunded: 500 }), "Refunded $5.00");
    assert.match(paymentSummary({ status: "paid", amountPaid: 500, refundStatus: "pending", amountRefundPending: 100 }), /Refund pending \$1.00/);
    assert.match(paymentSummary({ status: "paid", amountPaid: 500, refundStatus: "failed" }), /Refund failed/);
});
