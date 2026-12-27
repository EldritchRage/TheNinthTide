import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { nativeStudioTools, StudioTools } from "@/services/workflowService";

export default function NativeInquiryIntake() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const seen = useRef("");
    useEffect(() => {
        if (user?.role !== "admin" || !nativeStudioTools()) return undefined;
        let live = true;
        const check = async () => {
            try {
                const pending = await StudioTools.pendingInquiry();
                if (live && pending.id && pending.id !== seen.current) { seen.current = pending.id; navigate("/admin?tab=intelligence&intake=1"); }
            } catch { /* Native tools are unavailable in older installed builds. */ }
        };
        check();
        window.addEventListener("focus", check);
        window.addEventListener("ninthtideInquiryShared", check);
        return () => { live = false; window.removeEventListener("focus", check); window.removeEventListener("ninthtideInquiryShared", check); };
    }, [user?.uid, user?.role, navigate]);
    return null;
}
