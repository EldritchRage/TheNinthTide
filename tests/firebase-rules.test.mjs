import { after, before, beforeEach, describe, test } from "node:test";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from "firebase/firestore";
import { deleteObject, getBytes, ref, uploadBytes } from "firebase/storage";

const projectId = "demo-ninth-tide";
let environment;

before(async () => {
    environment = await initializeTestEnvironment({
        projectId,
        firestore: {
            host: "127.0.0.1",
            port: 8080,
            rules: await readFile("firestore.rules", "utf8"),
        },
        storage: {
            host: "127.0.0.1",
            port: 9199,
            rules: await readFile("storage.rules", "utf8"),
        },
    });
});

beforeEach(async () => {
    await environment.clearFirestore();
    await environment.clearStorage();
    await environment.withSecurityRulesDisabled(async (context) => {
        const db = context.firestore();
        await Promise.all([
            setDoc(doc(db, "users", "admin-user"), { role: "admin", email: "admin@example.com" }),
            setDoc(doc(db, "users", "artist-user"), { role: "artist", email: "artist@example.com" }),
            setDoc(doc(db, "users", "client-a"), { role: "client", email: "a@example.com" }),
            setDoc(doc(db, "users", "client-b"), { role: "client", email: "b@example.com" }),
            setDoc(doc(db, "users", "inactive-client"), { role: "client", email: "inactive@example.com" }),
            setDoc(doc(db, "users", "banned-client"), { role: "client", banType: "permanent" }),
            setDoc(doc(db, "users", "temporary-client"), { role: "client", banType: "temporary", bannedUntil: new Date(Date.now() + 3600000) }),
            setDoc(doc(db, "users", "expired-client"), { role: "client", banType: "temporary", bannedUntil: new Date(Date.now() - 3600000) }),
            setDoc(doc(db, "users", "existing-client"), { role: "client", existingClient: true }),
            setDoc(doc(db, "memberships", "client-a"), { ownerId: "client-a", status: "active" }),
            setDoc(doc(db, "memberships", "client-b"), { ownerId: "client-b", status: "active" }),
            setDoc(doc(db, "memberships", "inactive-client"), { ownerId: "inactive-client", status: "canceled" }),
            setDoc(doc(db, "clientProfiles", "profile-a"), { ownerId: "client-a", first_name: "A" }),
            setDoc(doc(db, "clientProfiles", "profile-b"), { ownerId: "client-b", first_name: "B" }),
            setDoc(doc(db, "appointments", "available-slot"), { ownerId: "admin-user", status: "available", audience: "everyone" }),
            setDoc(doc(db, "appointments", "public-slot"), { ownerId: "admin-user", status: "available", audience: "everyone" }),
            setDoc(doc(db, "appointments", "member-slot"), { ownerId: "admin-user", status: "available", audience: "members_only" }),
            setDoc(doc(db, "appointments", "existing-slot"), { ownerId: "admin-user", status: "available", audience: "existing_clients" }),
            setDoc(doc(db, "notifications", "member-news"), { audience: "members_only", title: "Members" }),
            setDoc(doc(db, "memberships", "banned-client"), { ownerId: "banned-client", status: "active" }),
            setDoc(doc(db, "appointments", "private-appointment"), { ownerId: "client-b", status: "requested" }),
            setDoc(doc(db, "appointments", "client-approved"), { ownerId: "client-a", status: "approved" }),
            setDoc(doc(db, "appointments", "client-completed"), { ownerId: "client-a", status: "completed" }),
            setDoc(doc(db, "consentForms", "draft-consent"), { ownerId: "client-a", appointmentId: "client-approved", status: "draft" }),
            setDoc(doc(db, "consentForms", "signed-consent"), { ownerId: "client-a", appointmentId: "client-approved", status: "signed", signedAt: new Date() }),
            setDoc(doc(db, "products", "shirt"), { name: "Studio Shirt", price: 25 }),
            setDoc(doc(db, "galleries", "public-tattoo"), { ownerId: "artist-user", finished_image_url: "https://example.com/tattoo.png" }),
            setDoc(doc(db, "orders", "order-a"), { ownerId: "client-a", status: "paid" }),
            setDoc(doc(db, "orders", "order-b"), { ownerId: "client-b", status: "paid" }),
        ]);
    });
});

after(async () => environment?.cleanup());

describe("Firestore authorization", () => {
    test("keeps workflow and family data private and prevents forged design approvals", async () => {
        await environment.withSecurityRulesDisabled(async (context) => {
            await setDoc(doc(context.firestore(), "studioLeads", "lead"), { clientId: "client-a", stage: "needs_design" });
            await setDoc(doc(context.firestore(), "studioWorkflow", "familyBusy"), { blocks: [] });
            await setDoc(doc(context.firestore(), "designApprovals", "design"), { clientId: "client-a", status: "pending", version: 1 });
        });
        const client = environment.authenticatedContext("client-a").firestore();
        const other = environment.authenticatedContext("client-b").firestore();
        const artist = environment.authenticatedContext("artist-user").firestore();
        const admin = environment.authenticatedContext("admin-user").firestore();
        await assertSucceeds(getDoc(doc(client, "designApprovals", "design")));
        await assertFails(getDoc(doc(other, "designApprovals", "design")));
        await assertFails(updateDoc(doc(client, "designApprovals", "design"), { status: "approved" }));
        await assertFails(updateDoc(doc(admin, "designApprovals", "design"), { status: "approved" }));
        await assertFails(setDoc(doc(client, "messages", "forged-design"), { ownerId: "client-a", senderId: "client-a", direction: "inbound", readByStudio: false, designApprovalId: "design" }));
        for (const db of [client, artist]) {
            await assertFails(getDoc(doc(db, "studioLeads", "lead")));
            await assertFails(getDoc(doc(db, "studioWorkflow", "familyBusy")));
        }
        await assertSucceeds(getDoc(doc(admin, "studioWorkflow", "familyBusy")));
        await assertFails(setDoc(doc(admin, "studioWorkflow", "policy"), { blockedWindows: [] }));
    });

    test("staff cannot bypass callable schedule checks but may cancel and set quotes", async () => {
        const admin = environment.authenticatedContext("admin-user").firestore();
        await assertFails(setDoc(doc(admin, "appointments", "bypass"), { ownerId: "client-a", status: "approved", date: "2030-01-07", time: "12:00" }));
        await assertFails(updateDoc(doc(admin, "appointments", "private-appointment"), { status: "approved" }));
        await assertFails(updateDoc(doc(admin, "appointments", "client-approved"), { time: "03:00" }));
        await assertSucceeds(updateDoc(doc(admin, "appointments", "client-approved"), { serviceAmountCents: 10000 }));
        await assertSucceeds(updateDoc(doc(admin, "appointments", "client-approved"), { status: "cancelled" }));
    });
    test("keeps account alerts admin-only and server-created", async () => {
        await environment.withSecurityRulesDisabled(async (context) => setDoc(doc(context.firestore(), "studioAlerts", "account-new"), { title: "New account", email: "private@example.com", readBy: [] }));
        for (const uid of ["client-a", "artist-user", "banned-client"]) {
            const db = environment.authenticatedContext(uid).firestore();
            await assertFails(getDoc(doc(db, "studioAlerts", "account-new")));
            await assertFails(setDoc(doc(db, "studioAlerts", "forged"), { title: "Fake" }));
        }
        const admin = environment.authenticatedContext("admin-user").firestore();
        await assertSucceeds(getDoc(doc(admin, "studioAlerts", "account-new")));
        await assertSucceeds(updateDoc(doc(admin, "studioAlerts", "account-new"), { readBy: ["admin-user"] }));
        await assertFails(updateDoc(doc(admin, "studioAlerts", "account-new"), { email: "changed@example.com" }));
        await assertFails(setDoc(doc(admin, "studioAlerts", "forged"), { title: "Fake" }));
    });

    test("only admins may register their own valid Android push device", async () => {
        const { serverTimestamp } = await import("firebase/firestore");
        const data = { ownerId: "admin-user", token: "test-device-token", platform: "android", updatedAt: serverTimestamp() };
        const admin = environment.authenticatedContext("admin-user").firestore();
        await assertSucceeds(setDoc(doc(admin, "adminPushTokens", "phone"), data));
        await assertFails(setDoc(doc(admin, "adminPushTokens", "other"), { ...data, ownerId: "client-a" }));
        await assertFails(setDoc(doc(admin, "adminPushTokens", "bad"), { ...data, token: "" }));
        for (const uid of ["client-a", "artist-user"]) {
            const db = environment.authenticatedContext(uid).firestore();
            await assertFails(getDoc(doc(db, "adminPushTokens", "phone")));
            await assertFails(setDoc(doc(db, "adminPushTokens", uid), { ...data, ownerId: uid }));
        }
        await assertSucceeds(deleteDoc(doc(admin, "adminPushTokens", "phone")));
    });
    test("blocks suspended credentials while allowing the suspension notice and expired bans", async () => {
        for (const uid of ["banned-client", "temporary-client"]) {
            const client = environment.authenticatedContext(uid).firestore();
            await assertSucceeds(getDoc(doc(client, "users", uid)));
            await assertFails(getDoc(doc(client, "products", "shirt")));
            await assertFails(updateDoc(doc(client, "users", uid), { banType: "none" }));
            await assertFails(setDoc(doc(client, "referenceImages", `image-${uid}`), { ownerId: uid }));
        }
        await assertSucceeds(getDoc(doc(environment.authenticatedContext("expired-client").firestore(), "products", "shirt")));
    });

    test("protects account eligibility and suspension fields at creation and update", async () => {
        const client = environment.authenticatedContext("client-a").firestore();
        for (const change of [{ existingClient: true }, { banType: "none" }, { bannedUntil: new Date() }]) {
            await assertFails(updateDoc(doc(client, "users", "client-a"), change));
        }
        const fresh = environment.authenticatedContext("new-client").firestore();
        await assertFails(setDoc(doc(fresh, "users", "new-client"), { role: "client", existingClient: true }));
        const staff = environment.authenticatedContext("artist-user").firestore();
        await assertSucceeds(updateDoc(doc(staff, "users", "client-a"), { existingClient: true }));
        await assertFails(updateDoc(doc(staff, "users", "client-a"), { role: "admin" }));
    });

    test("restricts appointment audiences for reads, claims, queries, and announcements", async () => {
        const outsider = environment.authenticatedContext("inactive-client").firestore();
        const member = environment.authenticatedContext("client-a").firestore();
        const existing = environment.authenticatedContext("existing-client").firestore();
        await assertSucceeds(getDoc(doc(member, "appointments", "member-slot")));
        await assertSucceeds(getDoc(doc(existing, "appointments", "existing-slot")));
        await assertFails(getDoc(doc(outsider, "appointments", "member-slot")));
        await assertFails(getDoc(doc(member, "appointments", "existing-slot")));
        await assertFails(getDoc(doc(outsider, "notifications", "member-news")));
        await assertSucceeds(getDoc(doc(member, "notifications", "member-news")));
        await assertSucceeds(getDocs(query(collection(member, "notifications"), where("audience", "in", ["everyone", "members_only"]))));
        await assertSucceeds(getDocs(query(collection(member, "memberships"), where("ownerId", "==", "client-a"))));
        await assertFails(updateDoc(doc(outsider, "appointments", "member-slot"), { ownerId: "inactive-client", status: "requested", audience: "everyone" }));
        await assertFails(getDocs(query(collection(outsider, "appointments"), where("status", "==", "available"))));
        await assertSucceeds(getDocs(query(collection(outsider, "appointments"), where("status", "==", "available"), where("audience", "in", ["everyone"]))));
        await assertSucceeds(getDocs(query(collection(member, "appointments"), where("status", "==", "available"), where("audience", "in", ["everyone", "members_only"]))));
        await assertSucceeds(updateDoc(doc(member, "appointments", "member-slot"), { ownerId: "client-a", status: "requested" }));
        await assertSucceeds(updateDoc(doc(existing, "appointments", "existing-slot"), { ownerId: "existing-client", status: "requested" }));
    });

    test("prevents fabricated bookings and price or payment tampering", async () => {
        const client = environment.authenticatedContext("client-a").firestore();
        await assertFails(setDoc(doc(client, "appointments", "fabricated"), { ownerId: "client-a", status: "requested" }));
        await assertFails(updateDoc(doc(client, "appointments", "public-slot"), { ownerId: "client-a", status: "requested", serviceAmountCents: 50 }));
        await assertFails(updateDoc(doc(client, "appointments", "client-approved"), { status: "cancelled", paymentStatus: "paid" }));
    });

    test("allows missing membership reads and prevents forged staff consent reviews", async () => {
        const client = environment.authenticatedContext("existing-client").firestore();
        await assertSucceeds(getDoc(doc(client, "memberships", "existing-client")));
        const staff = environment.authenticatedContext("artist-user").firestore();
        await assertFails(setDoc(doc(staff, "consentReviews", "signed-consent"), { artistSignature: "Forged" }));
        await environment.withSecurityRulesDisabled(async (context) => {
            await setDoc(doc(context.firestore(), "consentReviews", "signed-consent"), { reviewerId: "artist-user" });
        });
        await assertSucceeds(getDoc(doc(staff, "consentReviews", "signed-consent")));
        await assertFails(getDoc(doc(client, "consentReviews", "signed-consent")));
    });
    test("rejects anonymous access", async () => {
        const db = environment.unauthenticatedContext().firestore();
        await assertFails(getDoc(doc(db, "products", "shirt")));
    });

    test("prevents a client from reading another client's profile", async () => {
        const db = environment.authenticatedContext("client-a").firestore();
        await assertSucceeds(getDoc(doc(db, "clientProfiles", "profile-a")));
        await assertFails(getDoc(doc(db, "clientProfiles", "profile-b")));
    });

    test("allows staff to read client records", async () => {
        const db = environment.authenticatedContext("artist-user").firestore();
        await assertSucceeds(getDoc(doc(db, "clientProfiles", "profile-b")));
    });

    test("allows staff, but not clients, to remove public gallery tattoos", async () => {
        const client = environment.authenticatedContext("client-a").firestore();
        const artist = environment.authenticatedContext("artist-user").firestore();
        await assertFails(deleteDoc(doc(client, "galleries", "public-tattoo")));
        await assertSucceeds(deleteDoc(doc(artist, "galleries", "public-tattoo")));
    });

    test("prevents self-service role escalation", async () => {
        const db = environment.authenticatedContext("new-client").firestore();
        await assertSucceeds(setDoc(doc(db, "users", "new-client"), { role: "client", email: "new@example.com" }));
        await assertFails(updateDoc(doc(db, "users", "new-client"), { role: "admin" }));
    });

    test("prevents users from injecting a Stripe customer ID", async () => {
        const db = environment.authenticatedContext("client-a").firestore();
        await assertFails(updateDoc(doc(db, "users", "client-a"), { stripeCustomerId: "cus_spoofed" }));
    });

    test("shows available appointments but hides another client's request", async () => {
        const db = environment.authenticatedContext("client-a").firestore();
        await assertSucceeds(getDoc(doc(db, "appointments", "available-slot")));
        await assertFails(getDoc(doc(db, "appointments", "private-appointment")));
    });

    test("allows a client to claim an available appointment", async () => {
        const db = environment.authenticatedContext("client-a").firestore();
        await assertSucceeds(updateDoc(doc(db, "appointments", "available-slot"), {
            ownerId: "client-a",
            status: "requested",
            requested_by_name: "Client A",
            client_notes: "Test request",
        }));
    });

    test("allows clients to cancel their own pending or confirmed appointments only", async () => {
        const clientA = environment.authenticatedContext("client-a").firestore();
        const clientB = environment.authenticatedContext("client-b").firestore();
        await assertSucceeds(updateDoc(doc(clientA, "appointments", "client-approved"), { status: "cancelled" }));
        await assertFails(updateDoc(doc(clientA, "appointments", "client-completed"), { status: "cancelled" }));
        await assertFails(updateDoc(doc(clientA, "appointments", "private-appointment"), { status: "cancelled" }));
        await assertSucceeds(updateDoc(doc(clientB, "appointments", "private-appointment"), { status: "cancelled" }));
    });

    test("creates consent drafts only for the client's confirmed appointment", async () => {
        const clientA = environment.authenticatedContext("client-a").firestore();
        await assertSucceeds(setDoc(doc(clientA, "consentForms", "new-draft"), {
            ownerId: "client-a",
            appointmentId: "client-approved",
            status: "draft",
        }));
        await assertFails(setDoc(doc(clientA, "consentForms", "wrong-owner"), {
            ownerId: "client-a",
            appointmentId: "private-appointment",
            status: "draft",
        }));
    });

    test("keeps signed consent records immutable for clients and staff", async () => {
        const client = environment.authenticatedContext("client-a").firestore();
        const artist = environment.authenticatedContext("artist-user").firestore();
        await assertFails(updateDoc(doc(client, "consentForms", "signed-consent"), { client_signature: "Changed" }));
        await assertFails(deleteDoc(doc(client, "consentForms", "signed-consent")));
        await assertFails(updateDoc(doc(artist, "consentForms", "signed-consent"), { artist_signature: "Changed" }));
        await assertSucceeds(updateDoc(doc(client, "consentForms", "draft-consent"), { client_signature: "Client A" }));
    });

    test("keeps client conversations private and allows staff replies", async () => {
        const clientA = environment.authenticatedContext("client-a").firestore();
        const clientB = environment.authenticatedContext("client-b").firestore();
        const artist = environment.authenticatedContext("artist-user").firestore();

        const inbound = await assertSucceeds(addDoc(collection(clientA, "messages"), {
            ownerId: "client-a",
            senderId: "client-a",
            direction: "inbound",
            body: "Hello",
            readByStudio: false,
            readByClient: true,
        }));

        await assertSucceeds(getDoc(inbound));
        await assertFails(getDoc(doc(clientB, "messages", inbound.id)));
        await assertSucceeds(getDoc(doc(artist, "messages", inbound.id)));

        const outbound = await assertSucceeds(addDoc(collection(artist, "messages"), {
            ownerId: "client-a",
            senderId: "artist-user",
            direction: "outbound",
            body: "Studio reply",
            readByStudio: true,
            readByClient: false,
        }));
        await assertSucceeds(getDoc(doc(clientA, "messages", outbound.id)));
    });

    test("prevents clients from spoofing studio replies or another owner", async () => {
        const client = environment.authenticatedContext("client-a").firestore();
        await assertFails(addDoc(collection(client, "messages"), {
            ownerId: "client-b",
            senderId: "client-a",
            direction: "inbound",
            body: "Spoofed owner",
            readByStudio: false,
        }));
        await assertFails(addDoc(collection(client, "messages"), {
            ownerId: "client-a",
            senderId: "client-a",
            direction: "outbound",
            body: "Spoofed studio",
            readByStudio: true,
        }));
    });

    test("keeps orders private and server-created", async () => {
        const clientA = environment.authenticatedContext("client-a").firestore();
        const clientB = environment.authenticatedContext("client-b").firestore();
        const artist = environment.authenticatedContext("artist-user").firestore();
        await assertSucceeds(getDoc(doc(clientA, "orders", "order-a")));
        await assertFails(getDoc(doc(clientA, "orders", "order-b")));
        await assertSucceeds(getDoc(doc(artist, "orders", "order-b")));
        await assertFails(setDoc(doc(clientA, "orders", "fake"), { ownerId: "client-a", status: "paid" }));
    });

    test("allows active members into the party hub and blocks inactive clients", async () => {
        const active = environment.authenticatedContext("client-a").firestore();
        const inactive = environment.authenticatedContext("inactive-client").firestore();
        const message = doc(active, "partyMessages", "party-message");
        await assertSucceeds(setDoc(message, {
            ownerId: "client-a",
            senderName: "Client A",
            body: "See you there",
            createdAt: new Date(),
        }));
        await assertSucceeds(getDoc(message));
        await assertFails(getDoc(doc(inactive, "partyMessages", "party-message")));
        await assertSucceeds(setDoc(doc(active, "partyRsvps", "client-a"), {
            ownerId: "client-a",
            memberName: "Client A",
            status: "attending",
        }));
    });

    test("lets staff cancel a party while members can only read its status", async () => {
        const artist = environment.authenticatedContext("artist-user").firestore();
        const member = environment.authenticatedContext("client-a").firestore();
        await assertSucceeds(setDoc(doc(artist, "partySettings", "current"), { status: "cancelled", reason: "Weather" }));
        await assertSucceeds(getDoc(doc(member, "partySettings", "current")));
        await assertFails(setDoc(doc(member, "partySettings", "current"), { status: "active" }));
    });

    test("protects Studio Intelligence data and keeps consumption audits immutable", async () => {
        const artist = environment.authenticatedContext("artist-user").firestore();
        const client = environment.authenticatedContext("client-a").firestore();
        await assertSucceeds(setDoc(doc(artist, "inventoryItems", "black-ink"), { name: "Black Ink", currentQuantity: 8, unit: "oz" }));
        await assertSucceeds(getDoc(doc(artist, "inventoryItems", "black-ink")));
        await assertFails(getDoc(doc(client, "inventoryItems", "black-ink")));
        await assertFails(setDoc(doc(client, "inventoryItems", "fake"), { name: "Fake stock" }));
        await assertSucceeds(setDoc(doc(artist, "inventoryTransactions", "usage-1"), { type: "tattoo_consumption", items: [] }));
        await assertFails(updateDoc(doc(artist, "inventoryTransactions", "usage-1"), { type: "adjusted" }));
        await assertFails(deleteDoc(doc(artist, "inventoryTransactions", "usage-1")));
    });

    test("keeps party contributions server-controlled and relics private", async () => {
        const active = environment.authenticatedContext("client-a").firestore();
        const otherMember = environment.authenticatedContext("client-b").firestore();
        const artist = environment.authenticatedContext("artist-user").firestore();
        await assertFails(setDoc(doc(active, "partyContributions", "fake"), {
            ownerId: "client-a",
            amount: 45000,
            status: "paid",
        }));
        await assertSucceeds(setDoc(doc(artist, "relics", "relic-a"), {
            ownerId: "client-a",
            title: "Party Attendee",
            category: "party",
        }));
        await assertSucceeds(getDoc(doc(active, "relics", "relic-a")));
        await assertFails(getDoc(doc(otherMember, "relics", "relic-a")));
    });

    test("allows each active member one vote per suggested party date", async () => {
        const firstMember = environment.authenticatedContext("client-a").firestore();
        const secondMember = environment.authenticatedContext("client-b").firestore();
        const inactiveMember = environment.authenticatedContext("inactive-client").firestore();
        const suggestion = await assertSucceeds(addDoc(collection(firstMember, "partyDateSuggestions"), {
            ownerId: "client-a",
            memberName: "A",
            date: "2026-08-14",
        }));
        await assertSucceeds(setDoc(doc(firstMember, "partyDateVotes", `${suggestion.id}_client-a`), {
            ownerId: "client-a",
            suggestionId: suggestion.id,
        }));
        await assertSucceeds(setDoc(doc(secondMember, "partyDateVotes", `${suggestion.id}_client-b`), {
            ownerId: "client-b",
            suggestionId: suggestion.id,
        }));
        await assertFails(setDoc(doc(secondMember, "partyDateVotes", `${suggestion.id}_another-id`), {
            ownerId: "client-b",
            suggestionId: suggestion.id,
        }));
        await assertFails(setDoc(doc(inactiveMember, "partyDateVotes", `${suggestion.id}_inactive-client`), {
            ownerId: "inactive-client",
            suggestionId: suggestion.id,
        }));
    });
});

describe("Storage authorization", () => {
    test("design versions are private to their client/staff and cannot be overwritten or forged", async () => {
        const path = "designs/client-a/version-one/design.png";
        const admin = environment.authenticatedContext("admin-user").storage();
        const client = environment.authenticatedContext("client-a").storage();
        const other = environment.authenticatedContext("client-b").storage();
        await assertSucceeds(uploadBytes(ref(admin, path), new Uint8Array([1, 2, 3]), { contentType: "image/png" }));
        await assertSucceeds(getBytes(ref(client, path)));
        await assertFails(getBytes(ref(other, path)));
        await assertFails(uploadBytes(ref(client, "designs/client-a/forged/design.png"), new Uint8Array([1]), { contentType: "image/png" }));
        await assertFails(uploadBytes(ref(admin, path), new Uint8Array([4]), { contentType: "image/png" }));
        await assertFails(deleteObject(ref(admin, path)));
    });
    test("rejects banned uploads and reads even with active membership", async () => {
        for (const uid of ["banned-client", "temporary-client"]) {
            const storage = environment.authenticatedContext(uid).storage();
            await assertFails(uploadBytes(ref(storage, `users/${uid}/images/private.png`), new Uint8Array([1]), { contentType: "image/png" }));
            await assertFails(getBytes(ref(storage, "users/admin-user/relic-images/any.png")));
        }
        const expired = environment.authenticatedContext("expired-client").storage();
        await assertSucceeds(uploadBytes(ref(expired, "users/expired-client/images/private.png"), new Uint8Array([1]), { contentType: "image/png" }));
    });
    test("scopes government IDs to an owned draft consent and makes the object immutable", async () => {
        const client = environment.authenticatedContext("client-a").storage();
        const other = environment.authenticatedContext("client-b").storage();
        const artist = environment.authenticatedContext("artist-user").storage();
        const bytes = new Uint8Array([1, 2, 3]);
        const path = "users/client-a/consents/draft-consent/government-id/id.png";
        await assertSucceeds(uploadBytes(ref(client, path), bytes, { contentType: "image/png" }));
        await assertSucceeds(getBytes(ref(artist, path)));
        await assertFails(getBytes(ref(other, path)));
        await assertFails(uploadBytes(ref(client, path), bytes, { contentType: "image/png" }));
        await assertFails(deleteObject(ref(client, path)));
        await assertFails(uploadBytes(ref(client, "users/client-a/consents/signed-consent/government-id/id.png"), bytes, { contentType: "image/png" }));
        await assertFails(uploadBytes(ref(client, "users/client-a/consents/draft-consent/government-id/id.pdf"), bytes, { contentType: "application/pdf" }));
    });

    test("stores each generated consent PDF as a create-only private object", async () => {
        const client = environment.authenticatedContext("client-a").storage();
        const other = environment.authenticatedContext("client-b").storage();
        const bytes = new Uint8Array([37, 80, 68, 70]);
        const path = "users/client-a/consents/draft-consent/final/generated.pdf";
        await assertSucceeds(uploadBytes(ref(client, path), bytes, { contentType: "application/pdf" }));
        await assertFails(getBytes(ref(other, path)));
        await assertFails(uploadBytes(ref(client, path), bytes, { contentType: "application/pdf" }));
        await assertFails(deleteObject(ref(client, path)));
    });

    test("allows supported uploads only inside the user's folder", async () => {
        const storage = environment.authenticatedContext("client-a").storage();
        const image = new Uint8Array([137, 80, 78, 71]);
        await assertSucceeds(uploadBytes(ref(storage, "users/client-a/images/reference.png"), image, { contentType: "image/png" }));
        await assertFails(uploadBytes(ref(storage, "users/client-b/images/reference.png"), image, { contentType: "image/png" }));
        await assertFails(uploadBytes(ref(storage, "users/client-a/images/script.html"), image, { contentType: "text/html" }));
    });

    test("allows staff to read a client's upload but blocks another client", async () => {
        const clientStorage = environment.authenticatedContext("client-a").storage();
        const path = "users/client-a/images/private.png";
        await assertSucceeds(uploadBytes(ref(clientStorage, path), new Uint8Array([1, 2, 3]), { contentType: "image/png" }));
        await assertSucceeds(getBytes(ref(environment.authenticatedContext("admin-user").storage(), path)));
        await assertFails(getBytes(ref(environment.authenticatedContext("client-b").storage(), path)));
    });

    test("shares party references with active members only", async () => {
        const ownerStorage = environment.authenticatedContext("client-a").storage();
        const path = "users/client-a/party-references/design.png";
        await assertSucceeds(uploadBytes(ref(ownerStorage, path), new Uint8Array([1, 2, 3]), { contentType: "image/png" }));
        await assertSucceeds(getBytes(ref(environment.authenticatedContext("client-b").storage(), path)));
        await assertFails(getBytes(ref(environment.authenticatedContext("inactive-client").storage(), path)));
    });

    test("lets staff upload Relic artwork that authenticated recipients can view", async () => {
        const adminStorage = environment.authenticatedContext("admin-user").storage();
        const path = "users/admin-user/relic-images/party-badge.png";
        await assertSucceeds(uploadBytes(ref(adminStorage, path), new Uint8Array([1, 2, 3]), { contentType: "image/png" }));
        await assertSucceeds(getBytes(ref(environment.authenticatedContext("client-a").storage(), path)));
        await assertFails(uploadBytes(ref(environment.authenticatedContext("client-a").storage(), "users/client-a/relic-images/fake.png"), new Uint8Array([1, 2, 3]), { contentType: "image/png" }));
    });
});

test("rules test suite completed", () => assert.ok(environment));
