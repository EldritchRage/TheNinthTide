// Preview by default. Run with trusted Admin credentials; --apply writes changes.
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

async function main() {
    const projectId = process.argv.find((arg) => arg.startsWith("--project="))?.slice(10);
    if (!projectId) throw new Error("Pass --project=<firebase-project-id> explicitly.");
    let db;
    if (process.argv.includes("--firebase-login")) {
        const auth = require("firebase-tools/lib/auth");
        const account = auth.getProjectDefaultAccount(process.cwd());
        if (!account?.tokens?.refresh_token) throw new Error("Sign in with the Firebase CLI before using --firebase-login.");
        const api = require("firebase-tools/lib/api");
        const { Firestore } = require("@google-cloud/firestore");
        db = new Firestore({ projectId, credentials: {
            type: "authorized_user",
            client_id: api.clientId(),
            client_secret: api.clientSecret(),
            refresh_token: account.tokens.refresh_token,
        } });
    } else {
        initializeApp({ projectId });
        db = getFirestore();
    }
    const apply = process.argv.includes("--apply");
    const changes = new Map();
    const validAudiences = ["everyone", "members_only", "existing_clients"];
    for (const collection of ["appointments", "notifications"]) {
        for await (const snapshot of db.collection(collection).stream()) {
            const data = snapshot.data();
            if (!Object.hasOwn(data, "audience")) changes.set(snapshot.ref.path, { ref: snapshot.ref, data: { audience: "everyone" } });
            else if (!validAudiences.includes(data.audience)) console.warn(`Unknown audience left restricted: ${snapshot.ref.path}`);
            if (collection === "appointments" && data.status === "completed" && typeof data.ownerId === "string" && !data.ownerId.includes("/")) {
                const ref = db.doc(`users/${data.ownerId}`);
                const account = await ref.get();
                if (account.exists && account.data().role === "client" && !Object.hasOwn(account.data(), "existingClient")) {
                    changes.set(ref.path, { ref, data: { existingClient: true } });
                }
            }
        }
    }
    console.log(`${apply ? "Applying" : "Previewing"} ${changes.size} access updates.`);
    for (const { ref, data } of changes.values()) {
        if (apply) await db.runTransaction(async (transaction) => {
            const current = await transaction.get(ref);
            const field = Object.keys(data)[0];
            if (current.exists && !Object.hasOwn(current.data(), field)) transaction.update(ref, { ...data, updatedAt: FieldValue.serverTimestamp() });
        });
        console.log(`${apply ? "Checked" : "Would update"}: ${ref.path} (${Object.keys(data).join(", ")})`);
    }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
