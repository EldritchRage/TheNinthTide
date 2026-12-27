import { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { Bell } from "lucide-react";
import { connectAdminPush, disconnectAdminPushListeners, subscribeStudioAlerts } from "@/services/studioAlertsService";

export default function StudioAlertLink({ user, onClose }) {
    const [unread, setUnread] = useState(0);
    const navigate = useNavigate();
    useEffect(() => {
        connectAdminPush(user.uid, navigate).catch(() => {});
        const unsubscribe = subscribeStudioAlerts((alerts) => setUnread(alerts.filter((alert) => !alert.readBy?.includes(user.uid)).length), () => setUnread(0));
        return () => { unsubscribe(); disconnectAdminPushListeners().catch(() => {}); };
    }, [user.uid, navigate]);
    return <NavLink to="/studio-alerts" onClick={onClose} className="flex items-center gap-3 px-4 py-3 rounded-lg text-sm hover:bg-sidebar-accent">
        <Bell className="w-[18px] h-[18px] shrink-0" /><span>Studio alerts</span>
        {unread > 0 && <span aria-label={`${unread} unread studio alerts`} className="ml-auto bg-accent text-accent-foreground rounded-full px-2 text-xs">{unread}</span>}
    </NavLink>;
}
