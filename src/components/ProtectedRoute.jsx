import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";

export default function ProtectedRoute() {
    const { isAuthenticated, isLoadingAuth, user, logout } = useAuth();
    const location = useLocation();

    if (isLoadingAuth) {
        return <div className="fixed inset-0 flex items-center justify-center"><div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin" /></div>;
    }

    const until = user?.bannedUntil?.toDate?.();
    const isBanned = user?.banType === "permanent" || (user?.banType === "temporary" && until && until > new Date());
    if (isAuthenticated && isBanned) {
        return <div className="fixed inset-0 flex items-center justify-center bg-background p-6"><div className="max-w-md text-center bg-card border border-destructive/30 rounded-xl p-8"><h1 className="font-heading text-2xl text-destructive">Account Access Suspended</h1><p className="text-sm text-muted-foreground mt-3">{user.banType === "permanent" ? "This account has been permanently banned." : `This account is temporarily banned until ${until.toLocaleString()}.`}</p>{user.banReason && <p className="text-sm mt-3">{user.banReason}</p>}<button onClick={logout} className="mt-6 text-sm underline text-muted-foreground">Sign out</button></div></div>;
    }

    return isAuthenticated
        ? <Outlet />
        : <Navigate to="/login" replace state={{ from: location }} />;
}
