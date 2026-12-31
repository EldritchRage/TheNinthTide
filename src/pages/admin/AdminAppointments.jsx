import React, { useState, useEffect } from "react";
import { workflowService } from "@/services/workflowService";
import { dataService as base44 } from "@/services/dataService";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Check, X, Clock, Loader2, Hourglass, CheckCircle2, XCircle, Trash2 } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import CompleteTattooDialog from "@/components/studio-intelligence/CompleteTattooDialog";
import ConsentReviewDialog from "@/components/ConsentReviewDialog";
import { isSettledPayment, paymentSummary } from "@/lib/payments";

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
    const [amounts, setAmounts] = useState({});
    const [savingId, setSavingId] = useState("");
    const [cancellingId, setCancellingId] = useState("");
    const [error, setError] = useState("");
    const [completingAppointment, setCompletingAppointment] = useState(null);
    const [reviewingAppointment, setReviewingAppointment] = useState(null);

    const fetchAppointments = async () => {
        setLoading(true);
        try {
            const data = await base44.entities.Appointment.list("date", 50);
            setAppointments(data || []);
        } catch (err) {
            setError(err.message || "Unable to load appointments.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAppointments();
    }, []);

    const handleApprove = async (apt) => {
        try { await workflowService.approveAppointment(apt.id); await fetchAppointments(); }
        catch (reason) { setError(reason.message || "Unable to approve the appointment."); }
    };

    const handleDecline = async (apt) => {
        await base44.entities.Appointment.update(apt.id, { status: "declined" });
        fetchAppointments();
    };

    const handleCancel = async (apt) => {
        const paidNotice = apt.paymentStatus === "paid" ? " This will not automatically refund the payment." : "";
        if (!window.confirm(`Cancel this appointment?${paidNotice}`)) return;
        setCancellingId(apt.id);
        setError("");
        try {
            await base44.entities.Appointment.update(apt.id, { status: "cancelled" });
            await fetchAppointments();
        } catch (reason) {
            setError(reason.message || "Unable to cancel the appointment.");
        } finally {
            setCancellingId("");
        }
    };

    const handleDelete = async (apt) => {
        if (!window.confirm(`Permanently delete this ${apt.status} appointment? This cannot be undone.`)) return;
        setCancellingId(apt.id);
        setError("");
        try {
            await base44.entities.Appointment.delete(apt.id);
            await fetchAppointments();
        } catch (reason) {
            setError(reason.message || "Unable to delete the appointment.");
        } finally {
            setCancellingId("");
        }
    };

    const saveServiceAmount = async (apt) => {
        const dollars = Number(amounts[apt.id] ?? ((Number(apt.serviceAmountCents) || 0) / 100));
        const cents = Math.round(dollars * 100);
        if (!Number.isInteger(cents) || cents < 50) return;
        setSavingId(apt.id);
        await base44.entities.Appointment.update(apt.id, {
            serviceAmountCents: cents,
            paymentStatus: isSettledPayment(apt) ? apt.paymentStatus : "payment_due",
        });
        setSavingId("");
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
            <div>{error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}<EmptyState
                icon={Clock}
                title="No appointments"
                description="Create availability to start receiving appointment requests."
            /></div>
        );
    }

    return (
        <div className="space-y-3">
            {error && <p className="p-3 rounded-lg border border-destructive/30 bg-destructive/5 text-sm text-destructive">{error}</p>}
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
                                    {isSettledPayment(apt) && (
                                        <p className="text-xs text-green-500 mt-1">{paymentSummary(apt)}</p>
                                    )}
                                    <p className="text-[10px] text-muted-foreground/50 mt-1 uppercase tracking-wider">
                                        Audience: {apt.audience?.replace("_", " ")}
                                    </p>
                                </div>
                            </div>
                            <div className="flex flex-col items-end gap-2">
                                {apt.status !== "available" && <Button size="sm" variant="outline" onClick={() => setReviewingAppointment(apt)}>Review Consent</Button>}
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
                                {apt.status === "approved" && (
                                    <Button size="sm" onClick={() => setCompletingAppointment(apt)} className="gap-1 h-8 px-3">
                                        <CheckCircle2 className="w-3 h-3" /> Complete Tattoo
                                    </Button>
                                )}
                                {["available", "requested", "approved"].includes(apt.status) && (
                                    <Button size="sm" variant="outline" disabled={cancellingId === apt.id} onClick={() => handleCancel(apt)} className="gap-1 h-8 px-3 text-destructive hover:text-destructive">
                                        {cancellingId === apt.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <XCircle className="w-3 h-3" />} Cancel Appointment
                                    </Button>
                                )}
                                {["cancelled", "declined"].includes(apt.status) && (
                                    <Button size="sm" variant="outline" disabled={cancellingId === apt.id} onClick={() => handleDelete(apt)} className="gap-1 h-8 px-3 text-destructive hover:text-destructive">
                                        {cancellingId === apt.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />} Delete
                                    </Button>)}
                                {["approved", "completed"].includes(apt.status) && !isSettledPayment(apt) && (
                                    <div className="flex items-center gap-1.5">
                                        <span className="text-xs text-muted-foreground">$</span>
                                        <Input
                                            type="number"
                                            min="0.50"
                                            step="0.01"
                                            value={amounts[apt.id] ?? ((Number(apt.serviceAmountCents) || 0) / 100 || "")}
                                            onChange={(event) => setAmounts((current) => ({ ...current, [apt.id]: event.target.value }))}
                                            placeholder="Amount"
                                            className="h-8 w-24"
                                        />
                                        <Button size="sm" variant="outline" disabled={savingId === apt.id} onClick={() => saveServiceAmount(apt)} className="h-8">
                                            {savingId === apt.id ? <Loader2 className="w-3 h-3 animate-spin" /> : "Set payment"}
                                        </Button>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                );
            })}
            {completingAppointment && <CompleteTattooDialog appointment={completingAppointment} onClose={() => setCompletingAppointment(null)} onCompleted={fetchAppointments} />}
            {reviewingAppointment && <ConsentReviewDialog appointment={reviewingAppointment} onClose={() => setReviewingAppointment(null)} />}
        </div>
    );
}
