import { doc, runTransaction, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";

export async function fulfillOrder(orderId) {
    const ref = doc(db, "orders", orderId);
    await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(ref);
        const order = snapshot.data();
        if (!snapshot.exists() || !["paid", "partially_refunded"].includes(order.status)) {
            throw new Error("The order's payment status changed. Refresh before fulfilling it.");
        }
        transaction.update(ref, {
            status: order.status === "partially_refunded" ? order.status : "fulfilled",
            fulfillmentStatus: "fulfilled",
            fulfilledAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        });
    });
}
