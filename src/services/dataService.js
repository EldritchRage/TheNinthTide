import {
    addDoc,
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    limit as limitQuery,
    query,
    serverTimestamp,
    updateDoc,
    where,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { visibleRecord } from "@/lib/recordVisibility";

const collections = {
    Appointment: "appointments",
    ClientProfile: "clientProfiles",
    ConsentForm: "consentForms",
    CurrentTattooImage: "tattoos",
    DrownedGodTattoo: "galleries",
    Membership: "memberships",
    Message: "messages",
    Notification: "notifications",
    Order: "orders",
    Product: "products",
    ReferenceImage: "referenceImages",
    TradingCard: "tradingCards",
};

const studioReadable = new Set(["Product", "DrownedGodTattoo", "TradingCard"]);

function requireUser() {
    if (!auth.currentUser) throw new Error("Authentication required");
    return auth.currentUser;
}

function normalize(snapshot) {
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
}

function sortRecords(records, sort) {
    if (!sort) return records;
    const descending = sort.startsWith("-");
    const field = descending ? sort.slice(1) : sort;
    return records.sort((a, b) => {
        const left = a[field]?.toMillis?.() ?? a[field] ?? "";
        const right = b[field]?.toMillis?.() ?? b[field] ?? "";
        return (left > right ? 1 : left < right ? -1 : 0) * (descending ? -1 : 1);
    });
}

function entity(name) {
    const collectionName = collections[name];
    if (!collectionName) throw new Error(`Unknown entity: ${name}`);
    const collectionRef = collection(db, collectionName);

    const read = async (filters = {}, sort, max = 50) => {
        const user = requireUser();
        const userSnapshot = await getDoc(doc(db, "users", user.uid));
        const role = userSnapshot.data()?.role || "client";
        const isStaff = role === "admin" || role === "artist";
        let records;

        if (isStaff || studioReadable.has(name)) {
            records = normalize(await getDocs(query(collectionRef, limitQuery(max))));
        } else if (name === "Appointment" || name === "Notification") {
            const membership = await getDoc(doc(db, "memberships", user.uid));
            const audiences = ["everyone"];
            if (membership.data()?.status === "active") audiences.push("members_only");
            if (userSnapshot.data()?.existingClient === true) audiences.push("existing_clients");
            const constraints = [where("audience", "in", audiences), limitQuery(max)];
            if (name === "Appointment") constraints.unshift(where("status", "==", "available"));
            const available = normalize(await getDocs(query(collectionRef, ...constraints)));
            const owned = name === "Appointment"
                ? normalize(await getDocs(query(collectionRef, where("ownerId", "==", user.uid), limitQuery(max))))
                : [];
            records = [...new Map([...owned, ...available].map((item) => [item.id, item])).values()];
        } else {
            records = normalize(await getDocs(query(collectionRef, where("ownerId", "==", user.uid), limitQuery(max))));
        }

        records = records.filter((record) => visibleRecord(record, userSnapshot.data()) && Object.entries(filters).every(([field, value]) => record[field] === value));
        return sortRecords(records, sort).slice(0, max);
    };

    return {
        list: (sort, max) => read({}, sort, max),
        filter: (filters, sort, max) => read(filters, sort, max),
        create: async (data) => {
            const user = requireUser();
            const result = await addDoc(collectionRef, {
                ...data,
                ownerId: user.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
            });
            return { id: result.id, ...data, ownerId: user.uid };
        },
        update: async (id, data) => {
            await updateDoc(doc(db, collectionName, id), { ...data, updatedAt: serverTimestamp() });
            return { id, ...data };
        },
        delete: (id) => deleteDoc(doc(db, collectionName, id)),
    };
}

export const dataService = {
    entities: new Proxy(/** @type {Record<string, ReturnType<typeof entity>>} */ ({}), { get: (_target, name) => entity(name) }),
};
