import {
    addDoc, collection, deleteDoc, doc, getDocs, runTransaction,
    serverTimestamp, setDoc, updateDoc,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";

export const intelligenceCollections = {
    inventory: "inventoryItems",
    sessions: "tattooSessions",
    transactions: "inventoryTransactions",
    equipment: "studioEquipment",
    experiments: "workflowExperiments",
    suppliers: "suppliers",
    cart: "purchaseCartItems",
};

const requireArtist = () => {
    if (!auth.currentUser) throw new Error("Authentication required");
    return auth.currentUser;
};

const rows = (snapshot) => snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));

async function list(collectionName) {
    requireArtist();
    return rows(await getDocs(collection(db, collectionName)));
}

async function create(collectionName, data) {
    const user = requireArtist();
    const result = await addDoc(collection(db, collectionName), {
        ...data, createdBy: user.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
    return result.id;
}

export const studioIntelligenceService = {
    listInventory: () => list(intelligenceCollections.inventory),
    listSessions: () => list(intelligenceCollections.sessions),
    listEquipment: () => list(intelligenceCollections.equipment),
    listExperiments: () => list(intelligenceCollections.experiments),
    listSuppliers: () => list(intelligenceCollections.suppliers),
    listCart: () => list(intelligenceCollections.cart),
    createInventoryItem: (data) => create(intelligenceCollections.inventory, data),
    updateInventoryItem: (id, data) => updateDoc(doc(db, intelligenceCollections.inventory, id), { ...data, updatedAt: serverTimestamp() }),
    deleteInventoryItem: (id) => deleteDoc(doc(db, intelligenceCollections.inventory, id)),
    createEquipment: (data) => create(intelligenceCollections.equipment, data),
    updateEquipment: (id, data) => updateDoc(doc(db, intelligenceCollections.equipment, id), { ...data, updatedAt: serverTimestamp() }),
    deleteEquipment: (id) => deleteDoc(doc(db, intelligenceCollections.equipment, id)),
    createExperiment: (data) => create(intelligenceCollections.experiments, data),
    updateExperiment: (id, data) => updateDoc(doc(db, intelligenceCollections.experiments, id), { ...data, updatedAt: serverTimestamp() }),
    deleteExperiment: (id) => deleteDoc(doc(db, intelligenceCollections.experiments, id)),
    saveSupplier: (id, data) => setDoc(doc(db, intelligenceCollections.suppliers, id), { ...data, updatedAt: serverTimestamp() }, { merge: true }),
    addCartItem: (data) => create(intelligenceCollections.cart, data),
    removeCartItem: (id) => deleteDoc(doc(db, intelligenceCollections.cart, id)),

    completeTattoo: async ({ appointmentId, session }) => {
        const user = requireArtist();
        const sessionRef = doc(collection(db, intelligenceCollections.sessions));
        const transactionRef = doc(collection(db, intelligenceCollections.transactions));
        const appointmentRef = doc(db, "appointments", appointmentId);
        await runTransaction(db, async (transaction) => {
            const appointmentSnapshot = await transaction.get(appointmentRef);
            if (!appointmentSnapshot.exists()) throw new Error("Appointment not found");
            if (appointmentSnapshot.data().status !== "approved") throw new Error("Only confirmed appointments can be completed");

            const deductions = [];
            const inventoryUpdates = [];
            let supplyCostCents = 0;
            for (const usage of session.supplies || []) {
                const itemRef = doc(db, intelligenceCollections.inventory, usage.inventoryItemId);
                const itemSnapshot = await transaction.get(itemRef);
                if (!itemSnapshot.exists()) throw new Error(`Inventory item ${usage.inventoryItemId} no longer exists`);
                const item = itemSnapshot.data();
                const quantity = Math.max(0, Number(usage.quantity) || 0);
                const current = Number(item.currentQuantity) || 0;
                if (quantity > current) throw new Error(`${item.name} does not have enough stock`);
                const unitCostCents = Number(item.unitCostCents) || 0;
                supplyCostCents += Math.round(unitCostCents * quantity);
                deductions.push({ inventoryItemId: usage.inventoryItemId, name: item.name, quantity, unit: item.unit, unitCostCents, estimatedVolumeMl: Number(usage.estimatedVolumeMl) || null });
                inventoryUpdates.push({ itemRef, currentQuantity: current - quantity });
            }

            const record = {
                ...session,
                appointmentId,
                artistId: user.uid,
                clientId: appointmentSnapshot.data().ownerId || null,
                revenueCents: Number(appointmentSnapshot.data().amountPaid || appointmentSnapshot.data().serviceAmountCents) || 0,
                supplyCostCents,
                supplies: deductions,
                schemaVersion: 1,
                completedAt: serverTimestamp(),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
            };
            inventoryUpdates.forEach(({ itemRef, currentQuantity }) => transaction.update(itemRef, { currentQuantity, updatedAt: serverTimestamp() }));
            transaction.set(sessionRef, record);
            transaction.set(transactionRef, { type: "tattoo_consumption", tattooSessionId: sessionRef.id, appointmentId, items: deductions, createdBy: user.uid, createdAt: serverTimestamp() });
            transaction.update(appointmentRef, { status: "completed", tattooSessionId: sessionRef.id, completedAt: serverTimestamp(), updatedAt: serverTimestamp() });
            transaction.update(doc(db, "users", appointmentSnapshot.data().ownerId), { existingClient: true, updatedAt: serverTimestamp() });
        });
        return sessionRef.id;
    },
};
