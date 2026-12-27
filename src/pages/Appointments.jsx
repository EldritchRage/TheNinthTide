import React, { useState, useEffect, useRef } from "react";
import { dataService as base44 } from "@/services/dataService";
import { isSettledPayment, paymentSummary } from "@/lib/payments";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
    Calendar,
    Clock,
    Loader2,
    CheckCircle2,
    XCircle,
    Hourglass,
    Users,
    Crown,
    Globe,
    X,
    CreditCard,
} from "lucide-react";
import PageHeader from "@/components/PageHeader";
import ScheduleCalendar from "@/components/ScheduleCalendar";
import EmptyState from "@/components/EmptyState";
import { useAuth } from "@/lib/AuthContext";
import { commerceService, redirectToCheckout } from "@/services/commerceService";
import { useSearchParams } from "react-router-dom";

const audienceIcons = {
    everyone: Globe,
    members_only: Crown,
    existing_clients: Users,
};

const statusConfig = {
    available: { icon: Clock, label: "Available", class: "text-primary bg-primary/10" },
    requested: { icon: Hourglass, label: "Pending", class: "text-accent bg-accent/10" },
    approved: { icon: CheckCircle2, label: "Confirmed", class: "text-green-500 bg-green-500/10" },
    declined: { icon: XCircle, label: "Declined", class: "text-destructive bg-destructive/10" },
    completed: { icon: CheckCircle2, label: "Completed", class: "text-muted-foreground bg-muted" },
    cancelled: { icon: XCircle, label: "Cancelled", class: "text-destructive bg-destructive/10" },
};

export default function Appointments() {
    const { user } = useAuth();
    const [searchParams] = useSearchParams();
    const openingId = searchParams.get("opening");
    const handledOpening = useRef("");
    const [loading, setLoading] = useState(true);
    const [available, setAvailable] = useState([]);
    const [myAppointments, setMyAppointments] = useState([]);
    const [profile, setProfile] = useState(null);
    const [requestModal, setRequestModal] = useState(null);
    const [requesting, setRequesting] = useState(false);
    const [payingId, setPayingId] = useState("");
    const [paymentError, setPaymentError] = useState("");
    const [cancellingId, setCancellingId] = useState("");

    const fetchAppointments = async () => {
        setLoading(true);
        try {
            const [profiles, allAppts] = await Promise.all([
                base44.entities.ClientProfile.filter({ ownerId: user.uid }),
                base44.entities.Appointment.list("date", 50),
            ]);
            if (profiles?.[0]) setProfile(profiles[0]);
            const appts = allAppts || [];
            setAvailable(appts.filter((a) => a.status === "available"));
            setMyAppointments(appts.filter((a) => a.ownerId === user.uid && a.status !== "available" && a.status !== "cancelled"));
        } catch (err) {
            setPaymentError(err.message || "Unable to load appointments.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAppointments();
    }, [user.uid]);

    useEffect(() => {
        if (!loading && openingId && handledOpening.current !== openingId) {
            const opening = available.find((appointment) => appointment.id === openingId);
            if (opening) {
                handledOpening.current = openingId;
                setRequestModal({ ...opening, notes: "" });
            }
        }
    }, [available, loading, openingId]);

    const handleRequest = async () => {
        if (!requestModal) return;
        setRequesting(true);
        setPaymentError("");
        try {
            const name = profile ? `${profile.first_name} ${profile.last_name}` : "Client";
            await base44.entities.Appointment.update(requestModal.id, {
                ownerId: user.uid,
                status: "requested",
                requested_by_name: name,
                client_notes: requestModal.notes || "",
            });
            setRequestModal(null);
            fetchAppointments();
        } catch (err) {
            setPaymentError(err.message || "This opening is no longer available to your account.");
        } finally {
            setRequesting(false);
        }
    };

    const handlePayment = async (appointmentId) => {
        setPayingId(appointmentId);
        setPaymentError("");
        try {
            redirectToCheckout(await commerceService.createServiceCheckout(appointmentId));
        } catch (error) {
            setPaymentError(error.message || "Unable to start service payment.");
            setPayingId("");
        }
    };

    const handleCancel = async (appointment) => {
        const paidNotice = appointment.paymentStatus === "paid" ? " Your payment will not be refunded automatically; contact the studio about the refund." : "";
        if (!window.confirm(`Cancel this appointment request?${paidNotice}`)) return;
        setCancellingId(appointment.id);
        setPaymentError("");
        try {
            await base44.entities.Appointment.update(appointment.id, { status: "cancelled" });
            await fetchAppointments();
        } catch (error) {
            setPaymentError(error.message || "Unable to cancel the appointment.");
        } finally {
            setCancellingId("");
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-full min-h-[400px]">
                <div className="w-8 h-8 border-2 border-accent/20 border-t-accent rounded-full animate-spin" />
            </div>
        );
    }

    return (
        <div className="p-6 md:p-10 max-w-5xl mx-auto">
            <PageHeader
                accent="Schedule"
                title="Appointments"
                subtitle="Browse available studio openings and track your upcoming sessions."
            />

            <ScheduleCalendar />
            <div className="mb-10">
                <h2 className="font-heading text-xl mb-4 flex items-center gap-2">
                    <Clock className="w-5 h-5 text-accent" />
                    Available Openings
                </h2>
                {available.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {available.map((apt) => {
                            const AudienceIcon = audienceIcons[apt.audience] || Globe;
                            return (
                                <div
                                    key={apt.id}
                                    className="bg-card border border-border rounded-xl p-5 hover:border-accent/30 transition-all duration-300 animate-fade-in"
                                >
                                    <div className="flex items-start justify-between mb-3">
                                        <div>
                                            <p className="font-heading text-xl text-foreground">
                                                {new Date(apt.date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
                                            </p>
                                            <div className="flex items-center gap-1.5 text-sm text-muted-foreground mt-1">
                                                <Clock className="w-3.5 h-3.5" />
                                                {apt.time}
                                                {apt.estimated_hours && <span className="ml-1">· {apt.estimated_hours}h</span>}
                                            </div>
                                        </div>
                                        <span className="px-2.5 py-1 rounded-full bg-muted text-xs text-muted-foreground flex items-center gap-1">
                                            <AudienceIcon className="w-3 h-3" />
                                            {apt.audience === "members_only" ? "Members" : apt.audience === "existing_clients" ? "Existing" : "Everyone"}
                                        </span>
                                    </div>
                                    {apt.description && (
                                        <p className="text-sm text-muted-foreground mb-4">{apt.description}</p>
                                    )}
                                    <Button onClick={() => setRequestModal({ ...apt, notes: "" })} className="w-full" size="sm">
                                        Request This Opening
                                    </Button>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <EmptyState
                        icon={Calendar}
                        title="No openings available"
                        description="The studio currently has no unexpected openings. Check back soon — new availability is posted here as soon as it's created."
                    />
                )}
            </div>

            <div>
                <h2 className="font-heading text-xl mb-4 flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-primary" />
                    My Appointments
                </h2>
                {paymentError && <p className="mb-3 text-sm text-destructive">{paymentError}</p>}
                {myAppointments.length > 0 ? (
                    <div className="space-y-3">
                        {myAppointments.map((apt) => {
                            const config = statusConfig[apt.status] || statusConfig.available;
                            const StatusIcon = config.icon;
                            return (
                                <div
                                    key={apt.id}
                                    className="bg-card border border-border rounded-xl p-5 flex items-center justify-between animate-fade-in"
                                >
                                    <div className="flex items-center gap-4">
                                        <div className="w-12 h-12 rounded-lg bg-muted flex flex-col items-center justify-center border border-border">
                                            <span className="text-[10px] uppercase text-muted-foreground">
                                                {new Date(apt.date).toLocaleDateString("en-US", { month: "short" })}
                                            </span>
                                            <span className="font-heading text-lg leading-none">
                                                {new Date(apt.date).getDate()}
                                            </span>
                                        </div>
                                        <div>
                                            <p className="text-sm font-medium text-foreground">
                                                {apt.time}
                                                {apt.estimated_hours && <span className="text-muted-foreground ml-2">· {apt.estimated_hours}h</span>}
                                            </p>
                                            {apt.description && (
                                                <p className="text-xs text-muted-foreground mt-0.5">{apt.description}</p>
                                            )}
                                            {apt.client_notes && (
                                                <p className="text-xs text-muted-foreground/60 mt-0.5">Note: {apt.client_notes}</p>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex flex-col items-end gap-2">
                                        <span className={`px-3 py-1 rounded-full text-xs font-medium flex items-center gap-1.5 ${config.class}`}>
                                            <StatusIcon className="w-3 h-3" />
                                            {config.label}
                                        </span>
                                        {isSettledPayment(apt) ? (
                                            <span className="text-xs font-medium text-green-500">{paymentSummary(apt)}</span>
                                        ) : Number(apt.serviceAmountCents) > 0 && ["approved", "completed"].includes(apt.status) ? (
                                            <Button size="sm" onClick={() => handlePayment(apt.id)} disabled={payingId === apt.id} className="gap-2">
                                                {payingId === apt.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
                                                Pay ${(Number(apt.serviceAmountCents) / 100).toFixed(2)}
                                            </Button>
                                        ) : null}
                                        {["requested", "approved"].includes(apt.status) && (
                                            <Button size="sm" variant="outline" onClick={() => handleCancel(apt)} disabled={cancellingId === apt.id} className="gap-2 text-destructive hover:text-destructive">
                                                {cancellingId === apt.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <XCircle className="w-4 h-4" />}
                                                Cancel
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <EmptyState
                        icon={Calendar}
                        title="No appointments yet"
                        description="Your requested and confirmed appointments will appear here."
                    />
                )}
            </div>

            {requestModal && (
                <div
                    className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
                    onClick={() => setRequestModal(null)}
                >
                    <div
                        className="bg-card border border-border rounded-xl p-6 max-w-md w-full"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="font-heading text-xl">Request Opening</h3>
                            <button onClick={() => setRequestModal(null)} className="text-muted-foreground hover:text-foreground">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="bg-muted/50 rounded-lg p-4 mb-4 border border-border">
                            <p className="font-heading text-lg">
                                {new Date(requestModal.date).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
                            </p>
                            <p className="text-sm text-muted-foreground mt-1">
                                {requestModal.time} · {requestModal.estimated_hours}h estimated
                            </p>
                            {requestModal.description && (
                                <p className="text-sm text-muted-foreground mt-2">{requestModal.description}</p>
                            )}
                        </div>
                        <label className="text-xs uppercase tracking-wider text-muted-foreground mb-2 block">
                            Notes for the Artist (Optional)
                        </label>
                        <Textarea
                            value={requestModal.notes || ""}
                            onChange={(e) => setRequestModal({ ...requestModal, notes: e.target.value })}
                            placeholder="Tattoo idea, placement, size, etc."
                            className="mb-4"
                        />
                        <div className="flex gap-2">
                            <Button variant="ghost" onClick={() => setRequestModal(null)} className="flex-1">Cancel</Button>
                            <Button onClick={handleRequest} disabled={requesting} className="flex-1 gap-2">
                                {requesting ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" /> Requesting...
                                    </>
                                ) : (
                                    "Confirm Request"
                                )}
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
