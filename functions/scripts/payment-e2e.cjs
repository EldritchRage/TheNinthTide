// Deployed, test-mode-only payment verification. Keys and Firebase tokens stay in memory.
const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const Stripe = require("stripe");
const { Firestore, FieldValue } = require("@google-cloud/firestore");
const auth = require("firebase-tools/lib/auth");
const api = require("firebase-tools/lib/api");

exports.createHarness = function createHarness(root) {
    const project = "the-ninth-tide-app";
    const runId = `payment-e2e-${new Date().toISOString().slice(0, 10)}-${randomBytes(4).toString("hex")}`;
    const records = [];
    const users = [];
    const sessions = [];
    const results = [];
    let db, stripe, functions, webKey, productId, appointmentId;
    let googleHeaders;
    let previousParty, clockId, subscriptionId, successfulMethod;
    const safeError = (error) => ({ code: error.code || error.type || "test_failed", status: error.statusCode });
    async function google(url) {
        const response = await fetch(url, { headers: googleHeaders });
        const data = await response.json();
        if (!response.ok) throw Object.assign(new Error("Google request failed"), { code: data.error?.status });
        return data;
    }
    async function write(collection, id, data) {
        const ref = db.doc(`${collection}/${id}`);
        await ref.create({ ...data, testRunId: runId, createdAt: FieldValue.serverTimestamp() });
        records.push(ref.path);
        return id;
    }
    async function signup(label) {
        const email = `ninthtide.${label}.${runId}@example.com`;
        const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${webKey}`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password: randomBytes(32).toString("base64url"), returnSecureToken: true }),
        });
        const data = await response.json();
        if (!response.ok) throw Object.assign(new Error("Test signup failed"), { code: data.error?.message });
        const user = { uid: data.localId, token: data.idToken, email };
        users.push(user);
        await write("users", user.uid, { role: "client", email, displayName: `TEST ONLY ${label} ${runId}` });
        await write("clientProfiles", `${runId}-${label}`, { ownerId: user.uid, first_name: "TEST ONLY", last_name: label, email });
        return user;
    }
    async function call(name, data = {}, user = users[0]) {
        const fn = functions.find((item) => item.name.endsWith(`/${name}`));
        if (!fn?.serviceConfig?.uri) throw Object.assign(new Error("Function missing"), { code: "function_missing" });
        const response = await fetch(fn.serviceConfig.uri, {
            method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${user.token}` },
            body: JSON.stringify({ data: { origin: "http://localhost:5173", ...data } }),
        });
        const body = await response.json();
        if (!response.ok || body.error) throw Object.assign(new Error(body.error?.message || "Callable failed"), { code: body.error?.status || "callable_failed", statusCode: response.status });
        return body.result;
    }
    async function setup() {
        const account = auth.getProjectDefaultAccount(root);
        const access = await auth.getAccessToken(account.tokens.refresh_token, ["https://www.googleapis.com/auth/cloud-platform"]);
        googleHeaders = { Authorization: `Bearer ${access.access_token}` };
        const inventory = await google(`https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/us-central1/functions`);
        functions = inventory.functions;
        const webhook = functions.find((item) => item.name.endsWith("/stripeWebhook"));
        const binding = webhook.serviceConfig.secretEnvironmentVariables.find((item) => item.key === "STRIPE_SECRET_KEY");
        const secret = await google(`https://secretmanager.googleapis.com/v1/projects/${binding.projectId || project}/secrets/${binding.secret}/versions/${binding.version}:access`);
        const key = Buffer.from(secret.payload.data, "base64").toString("utf8").trim();
        if (!/^[sr]k_test_/.test(key)) throw Object.assign(new Error("Test key required"), { code: "live_key_refused" });
        stripe = new Stripe(key, { apiVersion: "2026-06-24.dahlia" });
        const [balance, stripeAccount] = await Promise.all([stripe.balance.retrieve(), stripe.accounts.retrieve()]);
        if (balance.livemode !== false || stripeAccount.id !== "acct_1TwxucDPdXX2Znir") throw Object.assign(new Error("Unexpected account"), { code: "account_or_mode_mismatch" });
        db = new Firestore({ projectId: project, credentials: { type: "authorized_user", client_id: api.clientId(), client_secret: api.clientSecret(), refresh_token: account.tokens.refresh_token } });
        const env = fs.readFileSync(path.join(root, ".env.local"), "utf8");
        webKey = env.match(/^VITE_FIREBASE_API_KEY\s*=\s*["']?([^\r\n"']+)/m)?.[1]?.trim();
        if (!webKey) throw Object.assign(new Error("Firebase web config missing"), { code: "web_config_missing" });
        await signup("payer");
        await signup("recipient");
        appointmentId = await write("appointments", `${runId}-service`, { ownerId: users[0].uid, status: "approved", description: `TEST ONLY service ${runId}`, serviceAmountCents: 500, audience: "everyone" });
        productId = await write("products", `${runId}-product`, { name: `TEST ONLY product ${runId}`, description: "Disposable payment verification fixture", price: 1, in_stock: true });
        return { runId, project, stripeAccount: stripeAccount.id, mode: "test", fixturesCreated: records.length };
    }
    async function checkout(flow) {
        let result;
        if (flow === "service") result = await call("createServiceCheckout", { appointmentId });
        else if (flow === "merch") result = await call("createMerchCheckout", { items: [{ productId, quantity: 2 }] });
        else if (flow === "membership") result = await call("createMembershipCheckout");
        else if (flow === "gift") result = await call("createGiftMembershipCheckout", { recipientEmail: users[1].email });
        else if (flow === "party") result = await call("createPartyContributionCheckout", { amount: 5 });
        else throw new Error("Unknown flow");
        if (result.orderId) records.push(`orders/${result.orderId}`);
        const customer = (await db.doc(`users/${users[0].uid}`).get()).data()?.stripeCustomerId;
        const list = await stripe.checkout.sessions.list({ customer, limit: 10 });
        const session = list.data.find((item) => item.url === result.url);
        if (!session || session.livemode) throw new Error("Test Checkout not found");
        sessions.push({ flow, id: session.id });
        return { flow, url: result.url, checkoutId: session.id, amount: session.amount_total, currency: session.currency, mode: session.mode };
    }
    async function verify(flow) {
        const item = sessions.findLast((session) => session.flow === flow);
        const session = await stripe.checkout.sessions.retrieve(item.id);
        const metadata = session.metadata;
        const docPath = flow === "service" ? `appointments/${metadata.appointmentId}`
            : flow === "merch" ? `orders/${metadata.orderId}`
            : flow === "party" ? `partyContributions/${metadata.contributionId}`
            : `memberships/${metadata.firebaseUid}`;
        if (!records.includes(docPath) && flow !== "service") records.push(docPath);
        const snapshot = await db.doc(docPath).get();
        const data = snapshot.data() || {};
        const status = flow === "service" ? data.paymentStatus : data.status;
        const events = await stripe.events.list({ type: "checkout.session.completed", limit: 50 });
        const event = events.data.find((event) => event.data.object.id === session.id);
        const receipt = event ? await db.doc(`stripeEvents/${event.id}`).get() : null;
        const expected = ["membership", "gift"].includes(flow) ? "active" : "paid";
        const result = { flow, checkoutId: session.id, checkoutStatus: session.status, paymentStatus: session.payment_status, amount: session.amount_total, firebaseStatus: status || "missing", expectedStatus: expected, webhookReceived: Boolean(receipt?.exists), passed: session.status === "complete" && session.payment_status === "paid" && status === expected && Boolean(receipt?.exists) };
        if (result.passed && !results.some((item) => item.flow === flow && item.passed)) results.push(result);
        return result;
    }
    async function portal() {
        const result = await call("createCustomerPortal");
        const repeat = await call("createMembershipCheckout");
        return { portalCreated: Boolean(result.url?.startsWith("https://billing.stripe.com/")), existingMembershipRedirectsToPortal: repeat.existingSubscription === true };
    }
    async function decline() {
        try {
            await stripe.paymentIntents.create({ amount: 100, currency: "usd", payment_method: "pm_card_chargeDeclined", confirm: true, automatic_payment_methods: { enabled: true, allow_redirects: "never" }, metadata: { testRunId: runId } });
            throw new Error("Expected decline did not occur");
        } catch (error) {
            if (error.code !== "card_declined") throw error;
            return { scenario: "declined_test_card", passed: true, declineCode: error.decline_code, paymentStatus: error.payment_intent?.status, liveMode: error.payment_intent?.livemode };
        }
    }
    async function createTestEvent() {
        const ref = db.doc("partySettings/current");
        await db.runTransaction(async (transaction) => {
            const current = await transaction.get(ref);
            previousParty = current.exists ? current.data() : null;
            if (previousParty?.status === "active" && !previousParty?.testRunId) throw Object.assign(new Error("An active studio event must not be replaced"), { code: "active_event_present" });
            if (previousParty) transaction.create(db.doc(`partySettings/${runId}-previous`), previousParty);
            const event = { title: "TEST ONLY — payment verification event", status: "active", reason: "Test-mode payment verification; no physical event is scheduled.", testRunId: runId, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() };
            transaction.create(db.doc(`partySettings/${runId}-event`), event);
            transaction.set(ref, event);
        });
        return { eventId: `${runId}-event`, status: "active", previousEventPreserved: Boolean(previousParty) };
    }
    async function createRenewalSimulation() {
        const clock = await stripe.testHelpers.testClocks.create({ frozen_time: Math.floor(Date.now() / 1000), name: runId });
        clockId = clock.id;
        const customer = await stripe.customers.create({ email: users[0].email, name: `TEST ONLY ${runId}`, test_clock: clockId, metadata: { testRunId: runId, firebaseUid: users[0].uid } });
        successfulMethod = await stripe.paymentMethods.create({ type: "card", card: { token: "tok_visa" } });
        await stripe.paymentMethods.attach(successfulMethod.id, { customer: customer.id });
        await stripe.customers.update(customer.id, { invoice_settings: { default_payment_method: successfulMethod.id } });
        await db.doc(`users/${users[0].uid}`).update({ stripeCustomerId: customer.id });
        const plan = (await db.doc("commerce/membership").get()).data();
        if (!plan?.stripePriceId) throw Object.assign(new Error("Membership catalog missing"), { code: "membership_price_missing" });
        const subscription = await stripe.subscriptions.create({ customer: customer.id, items: [{ price: plan.stripePriceId }], default_payment_method: successfulMethod.id, metadata: { firebaseUid: users[0].uid, checkoutType: "membership", testRunId: runId }, payment_behavior: "error_if_incomplete" });
        subscriptionId = subscription.id;
        records.push(`memberships/${users[0].uid}`);
        return { clockId, subscriptionId, status: subscription.status, nextRenewal: subscription.items.data[0].current_period_end };
    }
    async function advanceRenewal(fail = false) {
        const subscription = await stripe.subscriptions.retrieve(subscriptionId);
        if (fail) {
            const failing = await stripe.paymentMethods.create({ type: "card", card: { token: "tok_chargeCustomerFail" } });
            await stripe.paymentMethods.attach(failing.id, { customer: subscription.customer });
            await stripe.subscriptions.update(subscriptionId, { default_payment_method: failing.id });
        }
        const end = subscription.items.data[0].current_period_end;
        const advanced = await stripe.testHelpers.testClocks.advance(clockId, { frozen_time: end + 7200 });
        return { clockId, status: advanced.status, simulatedTime: end + 7200, failureExpected: fail };
    }
    async function renewalStatus() {
        const clock = await stripe.testHelpers.testClocks.retrieve(clockId);
        const subscription = await stripe.subscriptions.retrieve(subscriptionId, { expand: ["latest_invoice"] });
        const membership = (await db.doc(`memberships/${users[0].uid}`).get()).data();
        return { clockStatus: clock.status, subscriptionStatus: subscription.status, invoiceId: subscription.latest_invoice.id, invoiceStatus: subscription.latest_invoice.status, invoiceAmountPaid: subscription.latest_invoice.amount_paid, invoiceAmountDue: subscription.latest_invoice.amount_due, firebaseStatus: membership?.status || "missing" };
    }
    async function recoverRenewal() {
        const subscription = await stripe.subscriptions.update(subscriptionId, { default_payment_method: successfulMethod.id });
        const invoice = await stripe.invoices.pay(subscription.latest_invoice, { payment_method: successfulMethod.id });
        return { invoiceId: invoice.id, status: invoice.status, amountPaid: invoice.amount_paid };
    }
    async function refundTestCheckout(checkoutId, expectedRunId, amount) {
        const session = await stripe.checkout.sessions.retrieve(checkoutId);
        if (session.livemode !== false || session.mode !== "payment" || !session.payment_intent) throw new Error("Only paid test-mode one-time Checkout refunds are allowed");
        const owner = await db.doc(`users/${session.metadata.firebaseUid}`).get();
        if (owner.data()?.testRunId !== expectedRunId) throw new Error("Refund target must belong to the explicit test run");
        const refund = await stripe.refunds.create({ payment_intent: session.payment_intent, ...(amount ? { amount } : {}), metadata: { testRunId: runId } });
        return { checkoutId, refundId: refund.id, status: refund.status, amount: refund.amount, liveMode: session.livemode };
    }
    async function inspectTestCheckout(checkoutId) {
        const session = await stripe.checkout.sessions.retrieve(checkoutId, { expand: ["payment_intent.latest_charge"] });
        if (session.livemode !== false) throw new Error("Live object refused");
        const metadata = session.metadata;
        const collection = metadata.checkoutType === "merch" ? "orders" : metadata.checkoutType === "service" ? "appointments" : "partyContributions";
        const id = metadata.orderId || metadata.appointmentId || metadata.contributionId;
        const snapshot = await db.doc(`${collection}/${id}`).get();
        return { checkoutId, paymentMethodTypes: session.payment_method_types, stripeAmountRefunded: session.payment_intent?.latest_charge?.amount_refunded, stripeRefunded: session.payment_intent?.latest_charge?.refunded, firebaseStatus: snapshot.data()?.paymentStatus || snapshot.data()?.status, firebaseAmountRefunded: snapshot.data()?.amountRefunded ?? null };
    }
    async function cleanup() {
        const subscriptions = [];
        const customerIds = new Set();
        for (const user of users) {
            const data = (await db.doc(`users/${user.uid}`).get()).data();
            if (data?.stripeCustomerId) customerIds.add(data.stripeCustomerId);
        }
        for (const customer of customerIds) {
            for (const subscription of (await stripe.subscriptions.list({ customer, status: "all", limit: 100 })).data) {
                if (!["canceled", "incomplete_expired"].includes(subscription.status)) {
                    await stripe.subscriptions.cancel(subscription.id);
                    subscriptions.push(subscription.id);
                }
            }
        }
        // Keep test receipts as evidence; disable the test product and test login accounts.
        if (productId) await db.doc(`products/${productId}`).update({ in_stock: false, archived: true });
        if (previousParty !== undefined) await db.runTransaction(async (transaction) => {
            const current = await transaction.get(db.doc("partySettings/current"));
            if (current.data()?.testRunId !== runId) throw new Error("Party settings changed during testing; restore manually");
            transaction.set(db.doc(`partySettings/${runId}-event`), { status: "cancelled", reason: "Test completed", updatedAt: FieldValue.serverTimestamp() }, { merge: true });
            if (previousParty) transaction.set(db.doc("partySettings/current"), previousParty);
            else transaction.set(db.doc("partySettings/current"), { status: "cancelled", reason: "No studio event scheduled" });
        });
        for (const user of users) {
            const response = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts:update`, { method: "POST", headers: { ...googleHeaders, "Content-Type": "application/json" }, body: JSON.stringify({ localId: user.uid, disableUser: true }) });
            if (!response.ok) throw Object.assign(new Error("Disable test user failed"), { code: "test_user_cleanup_failed" });
        }
        return { canceledTestSubscriptions: subscriptions.length, disabledTestUsers: users.length, productArchived: Boolean(productId), retainedLabeledTestRecords: true };
    }
    return { setup, checkout, verify, portal, decline, createTestEvent, createRenewalSimulation, advanceRenewal, renewalStatus, recoverRenewal, refundTestCheckout, inspectTestCheckout, cleanup, safeError, report: () => ({ runId, results }), getSessionIds: () => sessions.map((item) => ({ ...item })) };
};
