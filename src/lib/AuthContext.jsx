import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { db } from "@/lib/firebase";
import { doc, onSnapshot } from "firebase/firestore";
import { ensureUserDocument, signOutUser } from "@/services/authService";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [isLoadingAuth, setIsLoadingAuth] = useState(true);
    const [authError, setAuthError] = useState(null);

    useEffect(() => {
        let unsubscribeUser = null;
        const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
        unsubscribeUser?.();
        unsubscribeUser = null;
        setIsLoadingAuth(true);
        setAuthError(null);
        try {
            if (firebaseUser) {
                const ensuredUser = await ensureUserDocument(firebaseUser);
                setUser(ensuredUser);
                unsubscribeUser = onSnapshot(doc(db, "users", firebaseUser.uid), (snapshot) => {
                    setUser({ uid: firebaseUser.uid, ...snapshot.data() });
                    setIsLoadingAuth(false);
                });
            } else {
                setUser(null);
            }
        } catch (error) {
            console.error("Unable to load the user profile", error);
            setUser(null);
            setAuthError({ type: "profile_unavailable", message: "Unable to load your account." });
        } finally {
            setIsLoadingAuth(false);
        }
        });
        return () => {
            unsubscribeAuth();
            unsubscribeUser?.();
        };
    }, []);

    const logout = useCallback(async () => {
        await signOutUser();
        setUser(null);
    }, []);

    const value = useMemo(() => ({
        user,
        role: user?.role || null,
        isAuthenticated: Boolean(user),
        isLoadingAuth,
        isLoadingPublicSettings: false,
        authChecked: !isLoadingAuth,
        authError,
        logout,
    }), [user, isLoadingAuth, authError, logout]);

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) throw new Error("useAuth must be used within an AuthProvider");
    return context;
}
