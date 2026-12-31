import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";

export default function RoleRoute({ allowedRoles }) {
    const { role } = useAuth();
    if (allowedRoles.includes(role)) return <Outlet />;
    const staff = role === "admin" || role === "artist";
    return <Navigate to={staff ? "/admin" : "/"} replace />;
}
