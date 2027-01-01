const { onCall, onRequest, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue, Timestamp } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");
const { getAuth } = require("firebase-admin/auth");
const { getMessaging } = require("firebase-admin/messaging");
const { createHash } = require("node:crypto");
const Stripe = require("stripe");
const { refundUpdates, refundPatch } = require("./refunds");
const { createMembershipNotifier, createOrderNotifier } = require("./purchase-alert-service");

initializeApp();
Object.assign(exports, require("./account-alerts"));
Object.assign(exports, require("./workflow"));
const db = getFirestore();
const stripeSecretKey = defineSecret("STRIPE_SECRET_KEY");
const stripeWebhookSecret = defineSecret("STRIPE_WEBHOOK_SECRET");
const MEMBERSHIP_PRICE_CENTS = 3000;
const REGION = "us-central1";
const STRIPE_API_VERSION = "2026-06-24.dahlia";
const CHECKOUT_INTEGRATION_ID = "ninthtide_qjvkmzra";
const ALLOWED_RETURN_HOSTS = new Set([
    "127.0.0.1",
    "localhost",
    "drowned-god-studio.sknight10510.chatgpt.site",
    "the-ninth-tide-app.web.app",
    "the-ninth-tide-app.firebaseapp.com",
    "theninthtide.com",
    "www.theninthtide.com",
    "theninthtide.pages.dev",
]);

function stripeClient() {
    return new Stripe(stripeSecretKey.value().trim(), { apiVersion: STRIPE_API_VERSION });
}

function returnOrigin(value) {
    let url;
    try {
        url = new URL(String(value || ""));
    } catch {
        throw new HttpsError("invalid-argument", "Invalid return URL.");
    }
    const isLocalHttp = url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname);
    if ((!isLocalHttp && url.protocol !== "https:") || !ALLOWED_RETURN_HOSTS.has(url.hostname)) {
        throw new HttpsError("invalid-argument", "Return URL is not allowed.");
    }
    return url.origin;
}

function isMissingStripeResource(error) {
    return error?.code === "resource_missing" || error?.raw?.code === "resource_missing";
}

async function requireUser(request) {
    if (!request.auth) throw new HttpsError("unauthenticated", "Sign in to continue.");
    const userSnapshot = await db.doc(`users/${request.auth.uid}`).get();
    if (!userSnapshot.exists) throw new HttpsError("permission-denied", "Account profile required.");
    const profile = userSnapshot.data();
    if (profile.banType === "permanent" ||
        (profile.banType === "temporary" && profile.bannedUntil?.toMillis?.() > Date.now())) {
        throw new HttpsError("permission-denied", "Account access is suspended.");
    }
    return { uid: request.auth.uid, email: request.auth.token.email || profile.email || "", profile };
}

async function requireStaff(request) {
    const user = await requireUser(request);
    if (!["admin", "artist"].includes(user.profile.role)) throw new HttpsError("permission-denied", "Studio access required.");
    return user;
}

async function requireAdmin(request) {
    const user = await requireUser(request);
    if (user.profile.role !== "admin") throw new HttpsError("permission-denied", "Administrator access required.");
    return user;
}

function consentHash(value) {
    return createHash("sha256").update(value).digest("hex");
}

async function verifiedConsentObject(bucket, storagePath, prefix, contentTypes) {
    if (typeof storagePath !== "string" || !storagePath.startsWith(prefix)) {
        throw new HttpsError("failed-precondition", "Consent attachment path is invalid.");
    }
    const file = bucket.file(storagePath);
    const [exists] = await file.exists();
    if (!exists) throw new HttpsError("failed-precondition", "A required consent attachment is missing.");
    const [metadata] = await file.getMetadata();
    if (!contentTypes.includes(metadata.contentType)) {
        throw new HttpsError("failed-precondition", "Consent attachment type is invalid.");
    }
    const [bytes] = await file.download();
    return { sha256: consentHash(bytes), size: bytes.length, contentType: metadata.contentType };
}

exports.finalizeConsent = onCall({ region: REGION }, async (request) => {
    const user = await requireUser(request);
    const consentId = String(request.data?.consentId || "");
    if (!consentId) throw new HttpsError("invalid-argument", "Consent ID is required.");

    const consentRef = db.doc(`consentForms/${consentId}`);
    const snapshot = await consentRef.get();
    if (!snapshot.exists) throw new HttpsError("not-found", "Consent record not found.");
    const consent = snapshot.data();
    if (consent.ownerId !== user.uid) throw new HttpsError("permission-denied", "This consent belongs to another client.");
    if (consent.status !== "draft") throw new HttpsError("failed-precondition", "This consent has already been finalized.");

    const appointment = await db.doc(`appointments/${consent.appointmentId}`).get();
    if (!appointment.exists || appointment.data().ownerId !== user.uid || appointment.data().status !== "approved") {
        throw new HttpsError("failed-precondition", "A confirmed appointment owned by this client is required.");
    }
    const requiredBooleans = ["risks_acknowledged", "not_impaired", "medical_complete", "questions_answered", "photo_records", "procedure_authorized", "aftercare_agreed"];
    if (!requiredBooleans.every((key) => consent[key] === true) || !String(consent.client_signature || "").trim()) {
        throw new HttpsError("failed-precondition", "Complete every required acknowledgment and signature.");
    }
    const health = consent.health_screening || {};
    if (Object.keys(health).length < 13 || Object.values(health).some((value) => !["yes", "no"].includes(value))) {
        throw new HttpsError("failed-precondition", "Complete every health screening question.");
    }

    const prefix = `users/${user.uid}/consents/${consentId}/`;
    const bucket = getStorage().bucket();
    const idFile = await verifiedConsentObject(bucket, consent.idAttachment?.storagePath, `${prefix}government-id/`, ["image/jpeg", "image/png", "image/webp"]);
    const pdfFile = await verifiedConsentObject(bucket, consent.finalPdf?.storagePath, `${prefix}final/`, ["application/pdf"]);
    const snapshotForHash = { ...consent };
    delete snapshotForHash.createdAt;
    delete snapshotForHash.updatedAt;

    await db.runTransaction(async (transaction) => {
        const current = await transaction.get(consentRef);
        if (!current.exists || current.data().ownerId !== user.uid || current.data().status !== "draft") {
            throw new HttpsError("aborted", "Consent changed while it was being finalized.");
        }
        if (!current.updateTime.isEqual(snapshot.updateTime)) {
            throw new HttpsError("aborted", "Consent changed while its attachments were being verified. Try again.");
        }
        transaction.update(consentRef, {
            status: "signed",
            signedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
            idAttachment: { ...consent.idAttachment, ...idFile },
            finalPdf: { ...consent.finalPdf, ...pdfFile },
            signedSnapshotSha256: consentHash(JSON.stringify(snapshotForHash)),
        });
    });
    return { consentId, status: "signed" };
});

exports.reviewConsent = onCall({ region: REGION }, async (request) => {
    const reviewer = await requireStaff(request);
    const consentId = String(request.data?.consentId || "");
    const artistSignature = String(request.data?.artistSignature || "").trim();
    if (!consentId || consentId.includes("/") || !artistSignature || artistSignature.length > 160 || request.data?.identityVerified !== true) {
        throw new HttpsError("invalid-argument", "Confirm identity verification and enter your full name.");
    }
    const consentRef = db.doc(`consentForms/${consentId}`);
    const reviewRef = db.doc(`consentReviews/${consentId}`);
    await db.runTransaction(async (transaction) => {
        const consent = await transaction.get(consentRef);
        const review = await transaction.get(reviewRef);
        if (!consent.exists || consent.data().status !== "signed" || !consent.data().signedSnapshotSha256) {
            throw new HttpsError("failed-precondition", "A finalized client consent is required.");
        }
        if (review.exists) throw new HttpsError("already-exists", "This consent has already been reviewed.");
        transaction.create(reviewRef, {
            consentId,
            appointmentId: consent.data().appointmentId,
            ownerId: consent.data().ownerId,
            signedSnapshotSha256: consent.data().signedSnapshotSha256,
            reviewerId: reviewer.uid,
            artistSignature,
            identityVerified: true,
            reviewedAt: FieldValue.serverTimestamp(),
        });
    });
    return { consentId, status: "reviewed" };
});

async function getOrCreateCustomer(stripe, user) {
    if (user.profile.stripeCustomerId) {
        try {
            const existing = await stripe.customers.retrieve(user.profile.stripeCustomerId);
            if (!existing.deleted) return existing.id;
        } catch (error) {
            if (!isMissingStripeResource(error)) throw error;
        }
    }
    const customer = await stripe.customers.create({
        email: user.email || undefined,
        name: user.profile.displayName || undefined,
        metadata: { firebaseUid: user.uid },
    });
    await db.doc(`users/${user.uid}`).set({ stripeCustomerId: customer.id, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return customer.id;
}

async function syncProductRecord(stripe, productId) {
    const ref = db.doc(`products/${productId}`);
    const snapshot = await ref.get();
    if (!snapshot.exists) throw new HttpsError("not-found", "Product not found.");
    const product = snapshot.data();
    const amount = Math.round(Number(product.price) * 100);
    if (!product.name || !Number.isInteger(amount) || amount < 50) throw new HttpsError("failed-precondition", "Product needs a valid name and price.");

    let stripeProductId = product.stripeProductId;
    if (stripeProductId) {
        try {
            await stripe.products.update(stripeProductId, {
                name: product.name,
                description: product.description || undefined,
                images: product.image_url ? [product.image_url] : [],
                active: product.in_stock !== false,
                metadata: { firestoreProductId: productId },
            });
        } catch (error) {
            if (!isMissingStripeResource(error)) throw error;
            stripeProductId = null;
        }
    }
    if (!stripeProductId) {
        const stripeProduct = await stripe.products.create({
            name: product.name,
            description: product.description || undefined,
            images: product.image_url ? [product.image_url] : [],
            active: product.in_stock !== false,
            metadata: { firestoreProductId: productId },
        });
        stripeProductId = stripeProduct.id;
        product.stripePriceId = null;
    }

    let stripePriceId = product.stripePriceId;
    if (stripePriceId) {
        try {
            const existingPrice = await stripe.prices.retrieve(stripePriceId);
            if (existingPrice.product !== stripeProductId) stripePriceId = null;
        } catch (error) {
            if (!isMissingStripeResource(error)) throw error;
            stripePriceId = null;
        }
    }
    if (!stripePriceId || product.stripePriceAmount !== amount) {
        const price = await stripe.prices.create({
            product: stripeProductId,
            currency: "usd",
            unit_amount: amount,
            metadata: { firestoreProductId: productId },
        });
        if (stripePriceId) await stripe.prices.update(stripePriceId, { active: false });
        stripePriceId = price.id;
    }

    await ref.set({
        stripeProductId,
        stripePriceId,
        stripePriceAmount: amount,
        stripeSyncedAt: FieldValue.serverTimestamp(),
        stripeSyncStatus: "synced",
    }, { merge: true });
    return { productId, stripeProductId, stripePriceId };
}

async function ensureMembershipPrice(stripe) {
    const configRef = db.doc("commerce/membership");
    const snapshot = await configRef.get();
    const config = snapshot.data() || {};
    if (config.stripePriceId && config.priceCents === MEMBERSHIP_PRICE_CENTS) {
        try {
            const existingPrice = await stripe.prices.retrieve(config.stripePriceId);
            if (existingPrice.active) return config;
        } catch (error) {
            if (!isMissingStripeResource(error)) throw error;
        }
    }

    let stripeProductId = config.stripeProductId;
    if (stripeProductId) {
        try {
            await stripe.products.retrieve(stripeProductId);
        } catch (error) {
            if (!isMissingStripeResource(error)) throw error;
            stripeProductId = null;
        }
    }
    if (!stripeProductId) {
        const product = await stripe.products.create({
            name: "Drowned God Studio Membership",
            description: "Monthly studio membership",
            metadata: { firebaseType: "membership" },
        });
        stripeProductId = product.id;
    }
    const price = await stripe.prices.create({
        product: stripeProductId,
        currency: "usd",
        unit_amount: MEMBERSHIP_PRICE_CENTS,
        recurring: { interval: "month" },
        metadata: { firebaseType: "membership" },
    });
    if (config.stripePriceId) {
        try {
            await stripe.prices.update(config.stripePriceId, { active: false });
        } catch (error) {
            if (!isMissingStripeResource(error)) throw error;
        }
    }
    const next = {
        stripeProductId,
        stripePriceId: price.id,
        priceCents: MEMBERSHIP_PRICE_CENTS,
        interval: "month",
        updatedAt: FieldValue.serverTimestamp(),
    };
    await configRef.set(next, { merge: true });
    return { ...next, updatedAt: null };
}

exports.syncStripeProduct = onCall({ region: REGION, secrets: [stripeSecretKey] }, async (request) => {
    await requireStaff(request);
    const productId = String(request.data?.productId || "");
    if (!productId) throw new HttpsError("invalid-argument", "Product ID is required.");
    return syncProductRecord(stripeClient(), productId);
});

exports.syncStripeCatalog = onCall({ region: REGION, secrets: [stripeSecretKey] }, async (request) => {
    await requireStaff(request);
    const stripe = stripeClient();
    const products = await db.collection("products").get();
    const synced = [];
    for (const product of products.docs) synced.push(await syncProductRecord(stripe, product.id));
    const membership = await ensureMembershipPrice(stripe);
    return { products: synced, membership };
});

exports.createMerchCheckout = onCall({ region: REGION, secrets: [stripeSecretKey] }, async (request) => {
    const user = await requireUser(request);
    const items = Array.isArray(request.data?.items) ? request.data.items : [];
    if (!items.length || items.length > 25) throw new HttpsError("invalid-argument", "Your cart is empty.");
    const stripe = stripeClient();
    const lineItems = [];
    const orderItems = [];
    let subtotal = 0;

    for (const item of items) {
        const productId = String(item.productId || "");
        const quantity = Number(item.quantity);
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
            throw new HttpsError("invalid-argument", "Choose a whole quantity between 1 and 20.");
        }
        const snapshot = await db.doc(`products/${productId}`).get();
        if (!snapshot.exists) throw new HttpsError("not-found", "A cart product no longer exists.");
        const product = snapshot.data();
        if (product.in_stock === false) throw new HttpsError("failed-precondition", `${product.name} is sold out.`);
        const synced = product.stripePriceId ? product : { ...product, ...(await syncProductRecord(stripe, productId)) };
        const amount = Math.round(Number(product.price) * 100);
        subtotal += amount * quantity;
        lineItems.push({ price: synced.stripePriceId, quantity });
        orderItems.push({ productId, name: product.name, quantity, unitAmount: amount, imageUrl: product.image_url || "" });
    }

    const orderRef = db.collection("orders").doc();
    const customer = await getOrCreateCustomer(stripe, user);
    const origin = returnOrigin(request.data?.origin);
    await orderRef.set({
        ownerId: user.uid,
        customerEmail: user.email,
        items: orderItems,
        subtotal,
        currency: "usd",
        status: "checkout_pending",
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
    });
    const session = await stripe.checkout.sessions.create({
        integration_identifier: CHECKOUT_INTEGRATION_ID,
        mode: "payment",
        customer,
        line_items: lineItems,
        success_url: `${origin}/merch?checkout=success&order=${orderRef.id}`,
        cancel_url: `${origin}/merch?checkout=cancelled`,
        allow_promotion_codes: true,
        billing_address_collection: "required",
        shipping_address_collection: { allowed_countries: ["US"] },
        metadata: { firebaseUid: user.uid, orderId: orderRef.id, checkoutType: "merch" },
        payment_intent_data: { metadata: { firebaseUid: user.uid, orderId: orderRef.id, checkoutType: "merch" } },
    });
    await orderRef.update({ stripeCheckoutSessionId: session.id, updatedAt: FieldValue.serverTimestamp() });
    return { url: session.url, orderId: orderRef.id };
});

exports.createServiceCheckout = onCall({ region: REGION, secrets: [stripeSecretKey] }, async (request) => {
    const user = await requireUser(request);
    const appointmentId = String(request.data?.appointmentId || "");
    if (!appointmentId) throw new HttpsError("invalid-argument", "Appointment ID is required.");

    const appointmentRef = db.doc(`appointments/${appointmentId}`);
    const appointmentSnapshot = await appointmentRef.get();
    if (!appointmentSnapshot.exists) throw new HttpsError("not-found", "Appointment not found.");
    const appointment = appointmentSnapshot.data();
    if (appointment.ownerId !== user.uid) throw new HttpsError("permission-denied", "This appointment belongs to another client.");
    if (!["approved", "completed"].includes(appointment.status)) {
        throw new HttpsError("failed-precondition", "The appointment must be confirmed before payment.");
    }
    if (["paid", "partially_refunded", "refunded"].includes(appointment.paymentStatus) || Number(appointment.amountRefunded) > 0) throw new HttpsError("already-exists", "This service already has a payment. Contact the studio about any additional charges.");

    const amount = Number(appointment.serviceAmountCents);
    if (!Number.isInteger(amount) || amount < 50 || amount > 5000000) {
        throw new HttpsError("failed-precondition", "The artist has not set a valid service amount.");
    }

    const stripe = stripeClient();
    if (appointment.stripeCheckoutSessionId) {
        try {
            const previous = await stripe.checkout.sessions.retrieve(appointment.stripeCheckoutSessionId);
            if (previous.status === "open") await stripe.checkout.sessions.expire(previous.id);
        } catch (error) {
            if (!isMissingStripeResource(error)) throw error;
        }
    }

    const customer = await getOrCreateCustomer(stripe, user);
    const origin = returnOrigin(request.data?.origin);
    const label = appointment.description || "Tattoo service";
    const metadata = { firebaseUid: user.uid, appointmentId, checkoutType: "service" };
    const session = await stripe.checkout.sessions.create({
        integration_identifier: CHECKOUT_INTEGRATION_ID,
        mode: "payment",
        customer,
        line_items: [{
            price_data: {
                currency: "usd",
                unit_amount: amount,
                product_data: { name: label, metadata: { appointmentId } },
            },
            quantity: 1,
        }],
        success_url: `${origin}/appointments?checkout=success&appointment=${appointmentId}`,
        cancel_url: `${origin}/appointments?checkout=cancelled`,
        metadata,
        payment_intent_data: { metadata },
    });
    await appointmentRef.set({
        paymentStatus: "checkout_pending",
        stripeCheckoutSessionId: session.id,
        updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    return { url: session.url };
});

exports.createPartyContributionCheckout = onCall({ region: REGION, secrets: [stripeSecretKey] }, async (request) => {
    const user = await requireUser(request);
    const partySettings = await db.doc("partySettings/current").get();
    if (partySettings.data()?.status === "cancelled") {
        throw new HttpsError("failed-precondition", "The current Tattoo Party is cancelled.");
    }
    const membershipSnapshot = await db.doc(`memberships/${user.uid}`).get();
    if (membershipSnapshot.data()?.status !== "active") {
        throw new HttpsError("permission-denied", "An active membership is required.");
    }
    const amount = Math.round(Number(request.data?.amount) * 100);
    if (!Number.isInteger(amount) || amount < 500 || amount > 45000) {
        throw new HttpsError("invalid-argument", "Choose a contribution between $5 and $450.");
    }
    const profiles = await db.collection("clientProfiles").where("ownerId", "==", user.uid).limit(1).get();
    const profile = profiles.docs[0]?.data() || {};
    const memberName = [profile.first_name, profile.last_name].filter(Boolean).join(" ") || user.profile.displayName || user.email || "Member";
    const contributionRef = db.collection("partyContributions").doc();
    await contributionRef.set({
        ownerId: user.uid,
        memberName,
        amount,
        status: "checkout_pending",
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
    });

    const stripe = stripeClient();
    const customer = await getOrCreateCustomer(stripe, user);
    const origin = returnOrigin(request.data?.origin);
    const metadata = {
        firebaseUid: user.uid,
        contributionId: contributionRef.id,
        checkoutType: "party_contribution",
    };
    const session = await stripe.checkout.sessions.create({
        integration_identifier: CHECKOUT_INTEGRATION_ID,
        mode: "payment",
        customer,
        line_items: [{
            price_data: {
                currency: "usd",
                unit_amount: amount,
                product_data: { name: "Members-Only Tattoo Party Pool" },
            },
            quantity: 1,
        }],
        success_url: `${origin}/tattoo-party?contribution=success`,
        cancel_url: `${origin}/tattoo-party?contribution=cancelled`,
        metadata,
        payment_intent_data: { metadata },
    });
    await contributionRef.update({
        stripeCheckoutSessionId: session.id,
        updatedAt: FieldValue.serverTimestamp(),
    });
    return { url: session.url };
});

exports.createMembershipCheckout = onCall({ region: REGION, secrets: [stripeSecretKey] }, async (request) => {
    const user = await requireUser(request);
    const stripe = stripeClient();
    const plan = await ensureMembershipPrice(stripe);
    const customer = await getOrCreateCustomer(stripe, user);
    const origin = returnOrigin(request.data?.origin);
    const subscriptions = await stripe.subscriptions.list({ customer, status: "all", limit: 100 });
    const existing = subscriptions.data.find((subscription) =>
        ["active", "trialing", "past_due", "unpaid", "paused"].includes(subscription.status),
    );
    if (existing) {
        const portal = await stripe.billingPortal.sessions.create({
            customer,
            return_url: `${origin}/membership`,
        });
        return { url: portal.url, existingSubscription: true };
    }
    const session = await stripe.checkout.sessions.create({
        integration_identifier: CHECKOUT_INTEGRATION_ID,
        mode: "subscription",
        customer,
        line_items: [{ price: plan.stripePriceId, quantity: 1 }],
        success_url: `${origin}/membership?checkout=success`,
        cancel_url: `${origin}/membership?checkout=cancelled`,
        allow_promotion_codes: true,
        metadata: { firebaseUid: user.uid, checkoutType: "membership" },
        subscription_data: { metadata: { firebaseUid: user.uid, checkoutType: "membership" } },
    });
    return { url: session.url };
});

exports.createGiftMembershipCheckout = onCall({ region: REGION, secrets: [stripeSecretKey] }, async (request) => {
    const purchaser = await requireUser(request);
    const recipientEmail = String(request.data?.recipientEmail || "").trim().toLowerCase();
    if (!recipientEmail || recipientEmail === purchaser.email.toLowerCase()) {
        throw new HttpsError("invalid-argument", "Enter another registered client's email.");
    }
    const matches = await db.collection("users").where("email", "==", recipientEmail).limit(1).get();
    if (matches.empty) throw new HttpsError("not-found", "No registered client uses that email.");
    const recipient = matches.docs[0];
    if (recipient.data().role !== "client") throw new HttpsError("failed-precondition", "Memberships can only be gifted to clients.");
    const existing = await db.doc(`memberships/${recipient.id}`).get();
    if (existing.data()?.status === "active") throw new HttpsError("already-exists", "That client already has an active membership.");

    const stripe = stripeClient();
    const plan = await ensureMembershipPrice(stripe);
    const customer = await getOrCreateCustomer(stripe, purchaser);
    const origin = returnOrigin(request.data?.origin);
    const metadata = {
        firebaseUid: recipient.id,
        giftedByUid: purchaser.uid,
        checkoutType: "membership_gift",
    };
    const session = await stripe.checkout.sessions.create({
        integration_identifier: CHECKOUT_INTEGRATION_ID,
        mode: "subscription",
        customer,
        line_items: [{ price: plan.stripePriceId, quantity: 1 }],
        success_url: `${origin}/membership?gift=success`,
        cancel_url: `${origin}/membership?gift=cancelled`,
        allow_promotion_codes: true,
        metadata,
        subscription_data: { metadata },
    });
    return { url: session.url };
});

exports.adminCancelMembership = onCall({ region: REGION, secrets: [stripeSecretKey] }, async (request) => {
    await requireAdmin(request);
    const uid = String(request.data?.uid || "");
    const ref = db.doc(`memberships/${uid}`);
    const snapshot = await ref.get();
    if (!snapshot.exists) throw new HttpsError("not-found", "Membership not found.");
    const membership = snapshot.data();
    if (membership.stripeSubscriptionId) {
        try {
            await stripeClient().subscriptions.cancel(membership.stripeSubscriptionId);
        } catch (error) {
            if (!isMissingStripeResource(error)) throw error;
        }
    }
    await ref.set({ status: "canceled", canceledByAdmin: true, canceledAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return { status: "canceled" };
});

exports.adminGiftMembership = onCall({ region: REGION }, async (request) => {
    const adminUser = await requireAdmin(request);
    const uid = String(request.data?.uid || "");
    const user = await db.doc(`users/${uid}`).get();
    if (!user.exists || user.data().role !== "client") throw new HttpsError("not-found", "Client not found.");
    await db.doc(`memberships/${uid}`).set({
        ownerId: uid,
        tier: "studio",
        status: "active",
        source: "studio_gift",
        giftedByUid: adminUser.uid,
        renewal_date: null,
        updatedAt: FieldValue.serverTimestamp(),
        createdAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    return { status: "active" };
});

exports.setClientBan = onCall({ region: REGION }, async (request) => {
    await requireAdmin(request);
    const uid = String(request.data?.uid || "");
    const mode = String(request.data?.mode || "none");
    if (!["none", "temporary", "permanent"].includes(mode)) throw new HttpsError("invalid-argument", "Invalid ban mode.");
    const target = await db.doc(`users/${uid}`).get();
    if (!target.exists || target.data().role !== "client") throw new HttpsError("not-found", "Client not found.");
    const update = { banType: mode, banReason: String(request.data?.reason || "").slice(0, 500), updatedAt: FieldValue.serverTimestamp() };
    if (mode === "temporary") {
        const until = new Date(String(request.data?.until || ""));
        if (!Number.isFinite(until.getTime()) || until <= new Date()) throw new HttpsError("invalid-argument", "Choose a future ban expiration.");
        update.bannedUntil = Timestamp.fromDate(until);
    } else {
        update.bannedUntil = null;
    }
    await target.ref.set(update, { merge: true });
    return { mode };
});

exports.deleteClientAccount = onCall({ region: REGION }, async (request) => {
    const adminUser = await requireAdmin(request);
    const uid = String(request.data?.uid || "");
    if (!uid) throw new HttpsError("invalid-argument", "Client uid is required.");
    if (uid === adminUser.uid) throw new HttpsError("permission-denied", "You cannot delete your own admin account.");
    const target = await db.doc(`users/${uid}`).get();
    if (!target.exists || target.data().role !== "client") {
        throw new HttpsError("not-found", "Client account not found.");
    }
    // Remove profile/membership records keyed to this client. Appointment and
    // message history is retained for studio records but orphaned from login.
    const batch = db.batch();
    const profiles = await db.collection("clientProfiles").where("ownerId", "==", uid).get();
    profiles.forEach((doc) => batch.delete(doc.ref));
    batch.delete(db.doc(`memberships/${uid}`));
    batch.delete(target.ref);
    await batch.commit();
    try {
        await getAuth().deleteUser(uid);
    } catch (error) {
        if (error?.code !== "auth/user-not-found") throw error;
    }
    return { deleted: true, uid };
});

exports.createCustomerPortal = onCall({ region: REGION, secrets: [stripeSecretKey] }, async (request) => {
    const user = await requireUser(request);
    const origin = returnOrigin(request.data?.origin);
    const stripe = stripeClient();
    const customer = await getOrCreateCustomer(stripe, user);
    const session = await stripe.billingPortal.sessions.create({
        customer,
        return_url: `${origin}/membership`,
    });
    return { url: session.url };
});

exports.stripeWebhook = onRequest({ region: REGION, secrets: [stripeSecretKey, stripeWebhookSecret] }, async (request, response) => {
    if (request.method !== "POST") return response.status(405).send("Method Not Allowed");
    let event;
    const stripe = stripeClient();
    try {
        event = stripe.webhooks.constructEvent(request.rawBody, request.headers["stripe-signature"], stripeWebhookSecret.value().trim());
    } catch (error) {
        return response.status(400).send(`Webhook Error: ${error.message}`);
    }

    const eventRef = db.doc(`stripeEvents/${event.id}`);
    const object = event.data.object;
    // Paid memberships and merch orders alert the studio. Membership: one
    // alert per paid invoice — the initial purchase (paid Checkout session
    // and/or first invoice, billing_reason subscription_create, converging
    // on the invoice ID) and each renewal invoice (subscription_cycle).
    // Unpaid/abandoned checkout, refunds, cancellations, and free studio
    // gifts (adminGiftMembership, no Stripe payment) never alert. Merch:
    // one alert per paid order (a $0 promo order still needs fulfilling).
    const purchaseAlerts = [];
    if (["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type)) {
        const uid = object.metadata?.firebaseUid;
        if (uid && !uid.includes("/") &&
            ["membership", "membership_gift"].includes(object.metadata?.checkoutType) &&
            object.payment_status === "paid" && object.amount_total > 0) {
            const subscriptionId = typeof object.subscription === "string" ? object.subscription : object.subscription?.id;
            const invoiceId = typeof object.invoice === "string" ? object.invoice : object.invoice?.id;
            // Without the invoice ID this would not converge with the
            // invoice.paid alert; that event covers the purchase instead.
            if (subscriptionId && invoiceId) {
                purchaseAlerts.push({
                    kind: "membership", uid, subscriptionId, invoiceId, amountCents: object.amount_total,
                    currency: object.currency, checkoutType: object.metadata.checkoutType,
                    membershipKind: "initial", fallbackName: object.customer_details?.name,
                });
            }
        }
        if (uid && !uid.includes("/") && object.metadata?.checkoutType === "merch" &&
            ["paid", "no_payment_required"].includes(object.payment_status)) {
            const orderId = object.metadata?.orderId;
            if (orderId && !orderId.includes("/")) {
                purchaseAlerts.push({
                    kind: "order", uid, orderId, amountCents: object.amount_total,
                    currency: object.currency, fallbackName: object.customer_details?.name,
                });
            }
        }
    }
    let update = null;
    const refunds = ["charge.refunded", "refund.created", "refund.updated", "refund.failed"].includes(event.type)
        ? await refundUpdates(stripe, db, event) : [];
    const checkoutEvents = ["checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed", "checkout.session.expired"];
    if (checkoutEvents.includes(event.type)) {
        const targets = {
            merch: ["orders", "orderId", "status"],
            service: ["appointments", "appointmentId", "paymentStatus"],
            party_contribution: ["partyContributions", "contributionId", "status"],
        };
        const target = targets[object.metadata?.checkoutType];
        const id = target && object.metadata?.[target[1]];
        if (id && !id.includes("/")) {
            const paid = ["paid", "no_payment_required"].includes(object.payment_status);
            const status = event.type === "checkout.session.expired" ? "expired"
                : event.type === "checkout.session.async_payment_failed" ? "payment_failed"
                : paid ? "paid" : "processing";
            const data = { [target[2]]: status, updatedAt: FieldValue.serverTimestamp() };
            if (["paid", "processing"].includes(status)) {
                Object.assign(data, {
                    stripePaymentIntentId: object.payment_intent || null,
                    stripeCustomerId: object.customer || null,
                    [target[0] === "orders" ? "amountTotal" : "amountPaid"]: paid ? object.amount_total ?? null : null,
                    paidAt: paid ? FieldValue.serverTimestamp() : null,
                });
                if (target[0] === "orders") Object.assign(data, {
                    customerDetails: object.customer_details || null,
                    shippingDetails: object.collected_information?.shipping_details || object.shipping_details || null,
                });
            }
            update = { ref: db.doc(`${target[0]}/${id}`), data, statusField: target[2], session: object };
        }
    }

    // Fetch current subscription state rather than applying stale delivery snapshots.
    const invoiceSubscription = object.parent?.subscription_details?.subscription || object.subscription;
    const subscriptionId = event.type.startsWith("customer.subscription.") ? object.id
        : ["invoice.payment_failed", "invoice.paid"].includes(event.type)
            ? (typeof invoiceSubscription === "string" ? invoiceSubscription : invoiceSubscription?.id) : null;
    if (subscriptionId) {
        const subscription = await stripe.subscriptions.retrieve(subscriptionId);
        const uid = subscription.metadata?.firebaseUid;
        if (uid && !uid.includes("/")) {
            const renewalDate = subscription.items?.data?.[0]?.current_period_end;
            update = {
                ref: db.doc(`memberships/${uid}`),
                data: {
                    ownerId: uid,
                    tier: "studio",
                    status: ["active", "trialing"].includes(subscription.status) ? "active" : subscription.status,
                    stripeSubscriptionId: subscription.id,
                    stripeCustomerId: subscription.customer,
                    stripePriceId: subscription.items?.data?.[0]?.price?.id || null,
                    renewal_date: renewalDate ? Timestamp.fromMillis(renewalDate * 1000) : null,
                    cancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end),
                    giftedByUid: subscription.metadata?.giftedByUid || null,
                    source: subscription.metadata?.checkoutType === "membership_gift" ? "purchased_gift" : "stripe",
                    stripeEventCreated: event.created,
                    updatedAt: FieldValue.serverTimestamp(),
                },
            };
            if (event.type === "invoice.paid" &&
                ["subscription_create", "subscription_cycle"].includes(object.billing_reason) &&
                object.amount_paid > 0 &&
                [undefined, "membership", "membership_gift"].includes(subscription.metadata?.checkoutType)) {
                purchaseAlerts.push({
                    kind: "membership", uid, subscriptionId: subscription.id, invoiceId: object.id,
                    amountCents: object.amount_paid, currency: object.currency,
                    checkoutType: subscription.metadata?.checkoutType || "membership",
                    membershipKind: object.billing_reason === "subscription_cycle" ? "renewal" : "initial",
                    fallbackName: object.customer_name,
                });
            }
        }
    }

    const duplicate = await db.runTransaction(async (transaction) => {
        const processed = await transaction.get(eventRef);
        if (processed.exists) return true;
        const current = update ? await transaction.get(update.ref) : null;
        const refundRecords = await Promise.all(refunds.map((item) => transaction.get(item.ref)));
        refunds.forEach((item, index) => {
            if (refundRecords[index].exists) transaction.update(item.ref, refundPatch(refundRecords[index].data(), item, FieldValue.serverTimestamp()));
        });
        if (update?.session) {
            const record = current.data();
            const settled = ["paid", "fulfilled", "refunded", "partially_refunded"].includes(record?.[update.statusField]);
            const sameSession = !record?.stripeCheckoutSessionId || record.stripeCheckoutSessionId === update.session.id;
            const stalePending = ["payment_failed", "expired"].includes(record?.[update.statusField]) && update.data[update.statusField] === "processing";
            if (current.exists && record.ownerId === update.session.metadata.firebaseUid && !settled && !stalePending &&
                (sameSession || update.data[update.statusField] === "paid")) {
                transaction.update(update.ref, update.data);
            }
        } else if (update && (!current.exists || (current.data().stripeEventCreated || 0) <= event.created)) {
            transaction.set(update.ref, update.data, { merge: true });
        }
        transaction.create(eventRef, { type: event.type, processedAt: FieldValue.serverTimestamp() });
        return false;
    });
    for (const purchase of purchaseAlerts) {
        try {
            const client = await db.doc(`users/${purchase.uid}`).get();
            const displayName = client.data()?.displayName || purchase.fallbackName || "A client";
            const deps = { db, messaging: getMessaging(), timestamp: () => FieldValue.serverTimestamp() };
            // A duplicate delivery only finishes a pending push; it must not
            // create an alert for a purchase processed earlier.
            if (purchase.kind === "membership") {
                await createMembershipNotifier(deps)({ ...purchase, kind: purchase.membershipKind, displayName, retryOnly: duplicate });
            } else {
                const order = await db.doc(`orders/${purchase.orderId}`).get();
                await createOrderNotifier(deps)({ ...purchase, items: order.data()?.items, displayName, retryOnly: duplicate });
            }
        } catch (error) {
            // The alert doc persists with pushStatus pending; a 500 makes
            // Stripe retry the event, and the retry finishes the push.
            console.error("Purchase alert failed", error);
            return response.status(500).send("Purchase alert delivery needs retry");
        }
    }
    return response.json({ received: true, ...(duplicate ? { duplicate: true } : {}) });
});
