import {
    GoogleAuthProvider,
    createUserWithEmailAndPassword,
    sendEmailVerification,
    sendPasswordResetEmail,
    signInWithEmailAndPassword,
    signInWithCredential,
    signInWithPopup,
    signInWithRedirect,
    signOut,
} from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { Capacitor } from "@capacitor/core";
import { withTimeout } from "@/lib/withTimeout";

const googleProvider = new GoogleAuthProvider();

export async function ensureUserDocument(firebaseUser) {
    const userRef = doc(db, "users", firebaseUser.uid);
    const snapshot = await getDoc(userRef);

    if (!snapshot.exists()) {
        await setDoc(userRef, {
            email: firebaseUser.email,
            displayName: firebaseUser.displayName || "",
            role: "client",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        });
    }

    const current = await getDoc(userRef);
    return { uid: firebaseUser.uid, ...current.data() };
}

export async function signInWithEmail(email, password) {
    return signInWithEmailAndPassword(auth, email, password);
}

export async function registerWithEmail(email, password) {
    const credential = await createUserWithEmailAndPassword(auth, email, password);
    await ensureUserDocument(credential.user);
    await sendEmailVerification(credential.user);
    return credential;
}

export async function signInWithGoogle(onProgress = (_message) => {}) {
    if (Capacitor.isNativePlatform()) {
        onProgress("Opening Google account chooser…");
        const { FirebaseAuthentication } = await import("@capacitor-firebase/authentication");
        const result = await withTimeout(
            FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true, useCredentialManager: false }),
            45000,
            "Google account selection did not finish. Close the app, reopen it, and try again."
        );
        const idToken = result.credential?.idToken;
        if (!idToken) throw new Error("Google did not return a sign-in credential. Please try again.");
        onProgress("Signing in to Firebase…");
        const credential = await withTimeout(
            signInWithCredential(auth, GoogleAuthProvider.credential(idToken)),
            30000,
            "Firebase sign-in timed out. Check your connection and try again."
        );
        onProgress("Loading your studio account…");
        await withTimeout(ensureUserDocument(credential.user), 30000, "Your studio profile could not be loaded. Please reopen the app and try again.");
        return credential;
    }
    try {
        const credential = await signInWithPopup(auth, googleProvider);
        await ensureUserDocument(credential.user);
        return credential;
    } catch (error) {
        if (["auth/network-request-failed", "auth/popup-blocked", "auth/cancelled-popup-request"].includes(error.code)) {
            await signInWithRedirect(auth, googleProvider);
            return null;
        }
        throw error;
    }
}

export const requestPasswordReset = (email) => sendPasswordResetEmail(auth, email);
export const signOutUser = async () => {
    const uid = auth.currentUser?.uid;
    if (uid && Capacitor.isNativePlatform()) {
        const { removeAdminPush } = await import("@/services/studioAlertsService");
        await removeAdminPush(uid).catch(() => {});
        try {
            const { StudioTools } = await import("@/services/workflowService");
            const pending = await StudioTools.pendingInquiry();
            if (pending.id) await StudioTools.acknowledgeInquiry({ id: pending.id });
        } catch { /* Older installed builds may not have native intake tools. */ }
    }
    return signOut(auth);
};
