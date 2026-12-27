import { useEffect, useState } from "react";
import { Bell, Check } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import PageHeader from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { markStudioAlertRead, subscribeStudioAlerts } from "@/services/studioAlertsService";

export default function StudioAlerts() {
    const { user } = useAuth();
    const [alerts, setAlerts] = useState([]);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);
    useEffect(() => subscribeStudioAlerts((items) => { setAlerts(items); setLoading(false); }, () => { setError("Unable to load studio alerts."); setLoading(false); }), []);
    return <div className="p-6 md:p-10 max-w-3xl mx-auto">
        <PageHeader accent="Studio" title="Studio alerts" subtitle="New account notifications for studio admins. Showing the latest 50 alerts." />
        {error && <p role="alert" className="text-destructive mb-4">{error}</p>}
        {loading && <p>Loading alerts…</p>}
        {!loading && !alerts.length && <p className="text-muted-foreground">No new-account alerts yet.</p>}
        <div className="space-y-3">{alerts.map((alert) => <article key={alert.id} className="p-5 rounded-xl border border-border bg-card flex gap-3">
            <Bell className="w-5 h-5 shrink-0 text-accent" />
            <div className="min-w-0 flex-1 break-words"><h2 className="font-medium">{alert.title}</h2><p>{alert.displayName}</p><p className="text-sm text-muted-foreground break-all">{alert.email}</p><p className="text-xs text-muted-foreground mt-2">{alert.createdAt?.toDate?.()?.toLocaleString() || "Just now"}</p>
                {!alert.readBy?.includes(user.uid) ? <Button variant="outline" size="sm" className="mt-3" onClick={() => markStudioAlertRead(alert.id, user.uid).catch(() => setError("Unable to mark alert read."))}>Mark read</Button> : <span className="flex items-center gap-1 mt-2 text-xs text-muted-foreground"><Check className="w-3 h-3" />Read</span>}
            </div>
        </article>)}</div>
    </div>;
}
