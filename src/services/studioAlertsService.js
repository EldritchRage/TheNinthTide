import { arrayUnion, collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { Capacitor } from "@capacitor/core";
import { db } from "@/lib/firebase";
import { withTimeout } from "@/lib/withTimeout";

export const supportsAndroidPush = () => Capacitor.getPlatform() === "android";
export const subscribeStudioAlerts = (callback, onError) => onSnapshot(
    query(collection(db, "studioAlerts"), orderBy("createdAt", "desc"), limit(50)),
    (snapshot) => callback(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))), onError
);
export const markStudioAlertRead = (id, uid) => updateDoc(doc(db, "studioAlerts", id), { readBy: arrayUnion(uid) });

let activeConnection;
export async function connectAdminPush(uid, navigate, requestPermission = false) {
    if (!supportsAndroidPush()) return false;
    if (!requestPermission && localStorage.getItem(`ninthtide-push-enabled-${uid}`) === "off") return false;
    const { PushNotifications } = await import("@capacitor/push-notifications");
    let permission = await PushNotifications.checkPermissions();
    if (requestPermission && permission.receive !== "granted") permission = await PushNotifications.requestPermissions();
    if (permission.receive !== "granted") return false;
    if (activeConnection?.uid === uid) return activeConnection.ready;
    await disconnectAdminPushListeners();
    const handles = [];
    let resolveRegistration;
    let rejectRegistration;
    const registration = new Promise((resolve, reject) => { resolveRegistration = resolve; rejectRegistration = reject; });
    const ready = withTimeout(registration, 20000, "Could not register this phone for notifications. Please try again.");
    // Attach immediately so an early native registration error is always handled.
    ready.catch(() => {});
    activeConnection = { uid, handles, ready };
    handles.push(await PushNotifications.addListener("registration", async ({ value }) => {
        if (activeConnection?.uid !== uid) return;
        try {
            const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
            const id = `${uid}_${hash}`;
            await setDoc(doc(db, "adminPushTokens", id), { ownerId: uid, token: value, platform: "android", updatedAt: serverTimestamp() });
            localStorage.setItem("ninthtide-push-device", JSON.stringify({ id, uid }));
            localStorage.setItem(`ninthtide-push-enabled-${uid}`, "on");
            resolveRegistration(true);
        } catch {
            rejectRegistration(new Error("Could not save this phone's notification registration. Please try again."));
        }
    }));
    handles.push(await PushNotifications.addListener("registrationError", () => rejectRegistration(new Error("Android could not register for notifications. Please try again."))));
    handles.push(await PushNotifications.addListener("pushNotificationActionPerformed", (event) => {
        // Follow the route the push payload names (e.g. /messages for a client
        // message), limited to in-app staff destinations.
        const route = event?.notification?.data?.route;
        const allowed = typeof route === "string" && ["/messages", "/studio-alerts", "/admin"].some((prefix) => route === prefix || route.startsWith(`${prefix}?`));
        navigate(allowed ? route : "/studio-alerts");
    }));
    await PushNotifications.createChannel({ id: "studio-accounts", name: "New studio accounts", description: "New Ninth Tide account alerts", importance: 4, visibility: 0 });
    try {
        await PushNotifications.register();
        return await ready;
    } catch (error) {
        await disconnectAdminPushListeners();
        throw error;
    }
}
export async function disconnectAdminPushListeners() {
    const previous = activeConnection;
    activeConnection = undefined;
    await Promise.all((previous?.handles || []).map((handle) => handle.remove()));
}
export async function removeAdminPush(uid) {
    localStorage.setItem(`ninthtide-push-enabled-${uid}`, "off");
    const saved = JSON.parse(localStorage.getItem("ninthtide-push-device") || "null");
    if (saved?.uid === uid) {
        await deleteDoc(doc(db, "adminPushTokens", saved.id));
        localStorage.removeItem("ninthtide-push-device");
    }
    await disconnectAdminPushListeners();
    if (supportsAndroidPush()) {
        const { PushNotifications } = await import("@capacitor/push-notifications");
        await PushNotifications.unregister();
    }
}
