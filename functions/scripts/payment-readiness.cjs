// Read-only diagnostics. Credentials are captured in memory and never printed.
const { execFileSync } = require("node:child_process");
const Stripe = require("stripe");
let phase = "credentials";

async function main() {
    const project = process.argv.find((arg) => arg.startsWith("--project="))?.slice(10) || "the-ninth-tide-app";
    let key = process.env.STRIPE_SECRET_KEY;
    if (!key && process.argv.includes("--firebase-secret")) {
        const cli = require.resolve("firebase-tools/lib/bin/firebase.js");
        let output;
        try {
            output = execFileSync(process.execPath, [cli, "functions:secrets:access", "STRIPE_SECRET_KEY", "--project", project], {
                encoding: "utf8", timeout: 45000, stdio: ["ignore", "pipe", "pipe"],
            });
        } catch (error) {
            const diagnostic = `${error.stdout || ""}\n${error.stderr || ""}`;
            const code = /403|PERMISSION_DENIED|permission denied/i.test(diagnostic) ? "secret_access_denied"
                : /404|not found|does not exist/i.test(diagnostic) ? "stripe_secret_not_found"
                : /auth|credentials/i.test(diagnostic) ? "firebase_authentication_required"
                : /ENOTFOUND|network|ECONN|EAI_AGAIN/i.test(diagnostic) ? "firebase_network_unavailable"
                : "firebase_secret_read_failed";
            throw Object.assign(new Error(), { code });
        }
        key = output.split(/\r?\n/).map((line) => line.trim()).find((line) => /^(sk|rk)_(test|live)_\S+$/.test(line));
    }
    if (!key) throw Object.assign(new Error(), { code: "stripe_credentials_unavailable" });
    const stripe = new Stripe(key.trim(), { apiVersion: "2026-06-24.dahlia" });
    phase = "stripe-read";
    const [balance, endpoints, sessions, events] = await Promise.all([
        stripe.balance.retrieve(),
        stripe.webhookEndpoints.list({ limit: 100 }),
        stripe.checkout.sessions.list({ limit: 10 }),
        stripe.events.list({ limit: 20 }),
    ]);
    const requiredEvents = ["checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed", "checkout.session.expired", "customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted", "invoice.payment_failed", "invoice.paid", "charge.refunded", "refund.created", "refund.updated", "refund.failed"];
    const summarize = (items, key) => items.reduce((totals, item) => ({ ...totals, [item[key]]: (totals[item[key]] || 0) + 1 }), {});
    console.log(JSON.stringify({
        project,
        mode: balance.livemode ? "live" : "test",
        webhooks: endpoints.data.map((endpoint) => ({
            url: endpoint.url,
            status: endpoint.status,
            apiVersion: endpoint.api_version,
            missingEvents: endpoint.enabled_events.includes("*") ? [] : requiredEvents.filter((name) => !endpoint.enabled_events.includes(name)),
        })),
        recentCheckoutSessions: { sampled: sessions.data.length, statuses: summarize(sessions.data, "status"), payments: summarize(sessions.data, "payment_status") },
        recentEvents: { sampled: events.data.length, pendingDelivery: events.data.filter((event) => event.pending_webhooks > 0).length },
        note: "Read-only configuration check; this does not verify a new end-to-end payment or webhook delivery.",
    }, null, 2));
}

main().catch((error) => {
    // SDK/CLI error payloads may contain credentials or customer data. Print codes only.
    console.error(JSON.stringify({ phase, error: error.code || error.type || error.name || "payment_readiness_check_failed", exitStatus: error.status }));
    process.exitCode = 1;
});
