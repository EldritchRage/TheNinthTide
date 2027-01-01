import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, Calendar, Check, Crown, MessageCircle, ShoppingBag, User } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import PageHeader from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { markStudioAlertRead, subscribeStudioAlerts } from "@/services/studioAlertsService";

// Where each alert type takes the artist when clicked. Message alerts open
// that client's thread, new-account alerts open that client's profile in the
// admin clients tab, membership purchases open that client's profile, and
// stale-calendar alerts open appointments.
function alertTarget(alert) {
    if (alert.type === "client_message" && alert.accountId) {
        return { to: `/messages?client=${encodeURIComponent(alert.accountId)}`, label: "Open conversation", icon: MessageCircle };
    }
    if (alert.type === "account_created" && alert.accountId) {
        return { to: `/admin?tab=clients&client=${encodeURIComponent(alert.accountId)}`, label: "View client profile", icon: User };
    }
    if (["membership_purchased", "membership_renewed"].includes(alert.type) && alert.accountId) {
        return { to: `/admin?tab=clients&client=${encodeURIComponent(alert.accountId)}`, label: "View client profile", icon: Crown };
    }
    if (alert.type === "merch_order_paid") {
        return { to: "/admin?tab=commerce", label: "View orders", icon: ShoppingBag };
    }
    if (alert.type === "stale_calendar_booking") {
        return { to: "/admin?tab=appointments", label: "View appointments", icon: Calendar };
    }
    return null;
}

export default function StudioAlerts() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [alerts, setAlerts] = useState([]);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);
    useEffect(() => subscribeStudioAlerts((items) => { setAlerts(items); setLoading(false); }, () => { setError("Unable to load studio alerts."); setLoading(false); }), []);

    const openAlert = (alert, target) => {
        if (!alert.readBy?.includes(user.uid)) markStudioAlertRead(alert.id, user.uid).catch(() => {});
        navigate(target.to);
    };

    return <div className="p-6 md:p-10 max-w-3xl mx-auto">
        <PageHeader accent="Studio" title="Studio alerts" subtitle="New accounts, client messages, membership purchases and renewals, merch orders, and booking alerts for studio admins. Showing the latest 50 alerts." />
        {error && <p role="alert" className="text-destructive mb-4">{error}</p>}
        {loading && <p>Loading alerts…</p>}
        {!loading && !alerts.length && <p className="text-muted-foreground">No studio alerts yet.</p>}
        <div className="space-y-3">{alerts.map((alert) => {
            const target = alertTarget(alert);
            const unread = !alert.readBy?.includes(user.uid);
            const detail = alert.preview || alert.email || "";
            const when = (alert.updatedAt || alert.createdAt)?.toDate?.()?.toLocaleString() || "Just now";
            const body = <>
                <h2 className="font-medium">{alert.title}{unread && <span className="ml-2 align-middle bg-accent text-accent-foreground rounded-full px-2 py-0.5 text-[10px] uppercase tracking-wider">New</span>}</h2>
                {alert.displayName && <p>{alert.displayName}</p>}
                {detail && <p className="text-sm text-muted-foreground break-all">{detail}</p>}
                {alert.messageCount > 1 && <p className="text-xs text-muted-foreground mt-1">{alert.messageCount} messages</p>}
                <p className="text-xs text-muted-foreground mt-2">{when}</p>
            </>;
            return <article key={alert.id} className="p-5 rounded-xl border border-border bg-card flex gap-3">
                <Bell className="w-5 h-5 shrink-0 text-accent" />
                <div className="min-w-0 flex-1 break-words">
                    {target
                        ? <button type="button" onClick={() => openAlert(alert, target)} className="block w-full text-left hover:opacity-80 transition-opacity" aria-label={`${target.label}: ${alert.displayName || alert.title}`}>{body}</button>
                        : body}
                    <div className="flex flex-wrap items-center gap-2 mt-3">
                        {target && <Button size="sm" className="gap-2" onClick={() => openAlert(alert, target)}><target.icon className="w-4 h-4" />{target.label}</Button>}
                        {unread
                            ? <Button variant="outline" size="sm" onClick={() => markStudioAlertRead(alert.id, user.uid).catch(() => setError("Unable to mark alert read."))}>Mark read</Button>
                            : <span className="flex items-center gap-1 text-xs text-muted-foreground"><Check className="w-3 h-3" />Read</span>}
                    </div>
                </div>
            </article>;
        })}</div>
    </div>;
}
