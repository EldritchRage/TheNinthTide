import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Check, X, Clock, Loader2, Hourglass, CheckCircle2, XCircle } from "lucide-react";
import EmptyState from "@/components/EmptyState";

const statusConfig = {
    available: { label: "Available", class: "text-primary bg-primary/10", icon: Clock },
    requested: { label: "Pending", class: "text-accent bg-accent/10", icon: Hourglass },
    approved: { label: "Confirmed", class: "text-green-500 bg-green-500/10", icon: CheckCircle2 },
    declined: { label: "Declined", class: "text-destructive bg-destructive/10", icon: XCircle },
    completed: { label: "Completed", class: "text-muted-foreground bg-muted", icon: CheckCircle2 },
    cancelled: { label: "Cancelled", class: "text-destructive bg-destructive/10", icon: XCircle },
};

export default function AdminAppointments() {
    const [appointments, setAppointments] = useState([]);
    const [loading, setLoading] = useState(true);

    const fetchAppointments = async () => {
        setLoading(true);
        try {
            const data = await base44.entities.Appointment.list("date", 50).catch(() => []);
            setAppointments(data || []);
        } catch (err) {
            // silent
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAppointments();
    }, []);

    const handleApprove = async (apt) => {
        await base44.entities.Appointment.update(apt.id, { status: "approved" });
        fetchAppointments();
    };

    const handleDecline = async (apt) => {
        await base44.entities.Appointment.update(apt.id, { status: "declined" });
        fetchAppointments();
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-32">
                <Loader2 className="w-6 h-6 text-accent animate-spin" />
            </div>
        );
    }

    if (appointments.length === 0) {
        return (
            <EmptyState
                icon={Clock}
                title="No appointments"
                description="Create availability to start receiving appointment requests."
            />
        );
    }

    return (
        <div className="space-y-3">
            {appointments.map((apt) => {
                const config = statusConfig[apt.status] || statusConfig.available;
                const StatusIcon = config.icon;
                return (
                    <div key={apt.id} className="bg-card border border-border rounded-xl p-5">
                        <div className="flex items-start justify-between gap-4">
                            <div className="flex items-start gap-4">
                                <div className="w-12 h-12 rounded-lg bg-muted flex flex-col items-center justify-center border border-border shrink-0">
                                    <span className="text-[10px] uppercase text-muted-foreground">
                                        {apt.date ? new Date(apt.date).toLocaleDateString("en-US", { month: "short" }) : "—"}
                                    </span>
                                    <span className="font-heading text-lg leading-none">
                                        {apt.date ? new Date(apt.date).getDate() : "—"}
                                    </span>
                                </div>
                                <div>
                                    <p className="text-sm font-medium text-foreground">
                                        {apt.time}
                                        {apt.estimated_hours && <span className="text-muted-foreground ml-2">· {apt.estimated_hours}h</span>}
                                    </p>
                                    {apt.description && <p className="text-xs text-muted-foreground mt-0.5">{apt.description}</p>}
                                    {apt.requested_by_name && (
                                        <p className="text-xs text-accent mt-1">Requested by: {apt.requested_by_name}</p>
                                    )}
                                    {apt.client_notes && (
                                        <p className="text-xs text-muted-foreground/60 mt-0.5">Note: {apt.client_notes}</p>
                                    )}
                                    <p className="text-[10px] text-muted-foreground/50 mt-1 uppercase tracking-wider">
                                        Audience: {apt.audience?.replace("_", " ")}
                                    </p>
                                </div>
                            </div>
                            <div className="flex flex-col items-end gap-2">
                                <span className={`px-2.5 py-1 rounded-full text-xs font-medium flex items-center gap-1.5 ${config.class}`}>
                                    <StatusIcon className="w-3 h-3" />
                                    {config.label}
                                </span>
                                {apt.status === "requested" && (
                                    <div className="flex gap-1.5">
                                        <Button size="sm" onClick={() => handleApprove(apt)} className="gap-1 h-8 px-3">
                                            <Check className="w-3 h-3" /> Approve
                                        </Button>
                                        <Button size="sm" variant="outline" onClick={() => handleDecline(apt)} className="gap-1 h-8 px-3 text-destructive">
                                            <X className="w-3 h-3" /> Decline
                                        </Button>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}