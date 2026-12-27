import {
    addDoc,
    collection,
    doc,
    getDocs,
    limit,
    onSnapshot,
    query,
    serverTimestamp,
    updateDoc,
    where,
    writeBatch,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";

const messagesRef = collection(db, "messages");

function currentUser() {
    if (!auth.currentUser) throw new Error("Authentication required");
    return auth.currentUser;
}

function normalize(snapshot) {
    return snapshot.docs
        .map((item) => ({ id: item.id, ...item.data() }))
        .sort((left, right) => {
            const a = left.createdAt?.toMillis?.() ?? 0;
            const b = right.createdAt?.toMillis?.() ?? 0;
            return a - b;
        });
}

function subscribe(messageQuery, onData, onError) {
    return onSnapshot(messageQuery, (snapshot) => onData(normalize(snapshot)), onError);
}

export function subscribeToClientThread(clientId, onData, onError) {
    return subscribe(query(messagesRef, where("ownerId", "==", clientId), limit(200)), onData, onError);
}

export function subscribeToStudioInbox(onData, onError) {
    return subscribe(query(messagesRef, limit(500)), onData, onError);
}

export async function loadClientDirectory() {
    const [usersSnapshot, profilesSnapshot] = await Promise.all([
        getDocs(query(collection(db, "users"), limit(500))),
        getDocs(query(collection(db, "clientProfiles"), limit(500))),
    ]);
    const profileNames = Object.fromEntries(profilesSnapshot.docs.map((item) => {
        const data = item.data();
        const fullName = [data.first_name, data.last_name].filter(Boolean).join(" ").trim();
        return [data.ownerId, { name: fullName, photoURL: data.profile_photo_url || "" }];
    }));
    return Object.fromEntries(usersSnapshot.docs.map((item) => {
        const data = item.data();
        return [item.id, {
            id: item.id,
            role: data.role || "client",
            name: profileNames[item.id]?.name || data.displayName || data.email || "Client",
            email: data.email || "",
            photoURL: profileNames[item.id]?.photoURL || data.photoURL || "",
        }];
    }));
}

export async function sendClientMessage(body, profile = {}) {
    const user = currentUser();
    return addDoc(messagesRef, {
        ownerId: user.uid,
        senderId: user.uid,
        senderName: profile.displayName || user.displayName || user.email || "Client",
        subject: "Studio conversation",
        body: body.trim(),
        direction: "inbound",
        type: "general",
        read: false,
        readByStudio: false,
        readByClient: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    });
}

export async function sendStudioReply(clientId, body, profile = {}) {
    const user = currentUser();
    return addDoc(messagesRef, {
        ownerId: clientId,
        senderId: user.uid,
        senderName: profile.displayName || user.displayName || user.email || "Studio",
        subject: "Studio conversation",
        body: body.trim(),
        direction: "outbound",
        type: "general",
        read: true,
        readByStudio: true,
        readByClient: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    });
}

export async function markStudioThreadRead(messages) {
    const unread = messages.filter((message) => message.direction === "inbound" && !message.readByStudio);
    if (!unread.length) return;
    const batch = writeBatch(db);
    unread.forEach((message) => batch.update(doc(db, "messages", message.id), {
        read: true,
        readByStudio: true,
        updatedAt: serverTimestamp(),
    }));
    await batch.commit();
}

export async function markClientThreadRead(messages) {
    const unread = messages.filter((message) => message.direction === "outbound" && !message.readByClient);
    if (!unread.length) return;
    const batch = writeBatch(db);
    unread.forEach((message) => batch.update(doc(db, "messages", message.id), {
        readByClient: true,
        updatedAt: serverTimestamp(),
    }));
    await batch.commit();
}

export async function markMessageRead(messageId, fields) {
    await updateDoc(doc(db, "messages", messageId), {
        ...fields,
        updatedAt: serverTimestamp(),
    });
}
