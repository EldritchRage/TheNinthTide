import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { dataService as base44 } from "@/services/dataService";
import { ChevronDown, Loader2, Users, Mail, Phone, Cake, Ban, Crown, Gift, ShieldOff, Trash2, MessageCircle, Sparkles } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import { formatCalendarDate } from "@/lib/date";
import { commerceService } from "@/services/commerceService";
import { collection, doc, getDocs, serverTimestamp, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Button } from "@/components/ui/button";
import { coverageGoalOptions, flashOptions, hasTattooPersonality, labelFor, labelsFor, meaningOptions, tattooStyleOptions } from "@/lib/tattooPersonality";

export default function AdminClients() {
    const [clients, setClients] = useState([]);
    const [loading, setLoading] = useState(true);
    const [expanded, setExpanded] = useState(null);
    const [memberships, setMemberships] = useState({});
    const [accounts, setAccounts] = useState({});
    const [busy, setBusy] = useState("");
    const [message, setMessage] = useState("");
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    // Deep link from a new-account studio alert: /admin?tab=clients&client=<uid>
    const targetClientId = searchParams.get("client") || "";
    const expandedForRef = useRef("");

    const fetchClients = async () => {
            try {
                const [data, membershipData, accountSnapshot] = await Promise.all([
                    base44.entities.ClientProfile.list("-created_date", 100).catch(() => []),
                    base44.entities.Membership.list("-created_date", 100).catch(() => []),
                    getDocs(collection(db, "users")),
                ]);
                setClients(data || []);
                setMemberships(Object.fromEntries(membershipData.map((item) => [item.ownerId, item])));
                setAccounts(Object.fromEntries(accountSnapshot.docs.map((item) => [item.id, item.data()])));
            } catch (err) {
                // silent
            } finally {
                setLoading(false);
            }
    };

    useEffect(() => {
        fetchClients();
    }, []);

    useEffect(() => {
        if (!targetClientId || expandedForRef.current === targetClientId) return;
        const target = clients.find((client) => client.ownerId === targetClientId);
        if (!target) return;
        expandedForRef.current = targetClientId;
        setExpanded(target.id);
        requestAnimationFrame(() => document.getElementById(`client-${targetClientId}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }, [targetClientId, clients]);

    const run = async (key, action, success) => {
        setBusy(key);
        setMessage("");
        try {
            await action();
            setMessage(success);
            await fetchClients();
        } catch (error) {
            setMessage(error.message || "Unable to complete that action.");
        } finally {
            setBusy("");
        }
    };

    const temporaryBan = (client) => {
        const until = window.prompt("Ban until when? Enter YYYY-MM-DD HH:MM");
        if (!until) return;
        const reason = window.prompt("Reason shown to the client (optional):") || "";
        run(`ban-${client.ownerId}`, () => commerceService.setClientBan({ uid: client.ownerId, mode: "temporary", until, reason }), "Temporary ban applied.");
    };

    const permanentBan = (client) => {
        if (!window.confirm(`Permanently ban ${client.first_name} ${client.last_name}?`)) return;
        const reason = window.prompt("Reason shown to the client (optional):") || "";
        run(`ban-${client.ownerId}`, () => commerceService.setClientBan({ uid: client.ownerId, mode: "permanent", reason }), "Permanent ban applied.");
    };

    const deleteAccount = (client) => {
        const name = `${client.first_name || ""} ${client.last_name || ""}`.trim() || "this client";
        if (!window.confirm(`Permanently delete ${name}'s account? Their login, profile, and membership record will be removed. This cannot be undone.`)) return;
        if (!window.confirm(`Are you absolutely sure? Delete ${name} for good?`)) return;
        run(`delete-${client.ownerId}`, () => commerceService.deleteClientAccount(client.ownerId), "Client account deleted.");
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-32">
                <Loader2 className="w-6 h-6 text-accent animate-spin" />
            </div>
        );
    }

    if (clients.length === 0 && !targetClientId) {
        return (
            <EmptyState
                icon={Users}
                title="No clients registered"
                description="Client profiles will appear here once they complete onboarding."
            />
        );
    }

    return (
        <div className="space-y-2">
            {message && <p className="p-3 rounded-lg border border-border bg-muted/30 text-sm">{message}</p>}
            {targetClientId && !clients.some((client) => client.ownerId === targetClientId) && (
                <div className="bg-card border border-accent/40 rounded-xl p-4 space-y-3">
                    <p className="text-sm">
                        {accounts[targetClientId]
                            ? `${accounts[targetClientId].displayName || accounts[targetClientId].email || "This new account"} has an account but has not completed onboarding yet, so there is no client profile to show.`
                            : "That client profile could not be found. The account may have been deleted."}
                    </p>
                    {accounts[targetClientId] && (
                        <Button size="sm" className="gap-2" onClick={() => navigate(`/messages?client=${encodeURIComponent(targetClientId)}`)}>
                            <MessageCircle className="w-4 h-4" /> Message
                        </Button>
                    )}
                </div>
            )}
            {clients.map((client) => (
                <div key={client.id} id={`client-${client.ownerId}`} className="bg-card border border-border rounded-xl overflow-hidden scroll-mt-6">
                    <button
                        onClick={() => setExpanded(expanded === client.id ? null : client.id)}
                        className="w-full flex items-center justify-between p-4 hover:bg-muted/30 transition-colors"
                    >
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary/20 to-accent/20 border border-border flex items-center justify-center font-heading text-sm">
                                {client.first_name?.[0]}{client.last_name?.[0]}
                            </div>
                            <div className="text-left">
                                <p className="text-sm font-medium text-foreground">
                                    {client.first_name} {client.last_name}
                                </p>
                                <p className="text-xs text-muted-foreground">{client.email}</p>
                            </div>
                        </div>
                        <ChevronDown
                            className={`w-4 h-4 text-muted-foreground transition-transform ${expanded === client.id ? "rotate-180" : ""}`}
                        />
                    </button>
                    {expanded === client.id && (
                        <div className="px-4 pb-4 pt-2 border-t border-border grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <p className="text-xs uppercase tracking-wider text-accent/70">Contact</p>
                                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                    <Mail className="w-3.5 h-3.5" /> {client.email || "—"}
                                </div>
                                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                    <Phone className="w-3.5 h-3.5" /> {client.phone_number || "—"}
                                </div>
                                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                    <Cake className="w-3.5 h-3.5" /> {formatCalendarDate(client.birthday) || "—"}
                                </div>
                                <p className="text-sm text-muted-foreground">{client.home_address || "No address on file"}</p>
                            </div>
                            <div className="space-y-2">
                                <p className="text-xs uppercase tracking-wider text-accent/70">Medical</p>
                                <p className="text-sm text-muted-foreground"><span className="text-foreground/60">Allergies:</span> {client.allergies || "None"}</p>
                                <p className="text-sm text-muted-foreground"><span className="text-foreground/60">Skin:</span> {client.skin_conditions || "None"}</p>
                                <p className="text-sm text-muted-foreground"><span className="text-foreground/60">Medications:</span> {client.current_medications || "None"}</p>
                                <p className="text-sm text-muted-foreground"><span className="text-foreground/60">Emergency:</span> {client.emergency_contact_name || "—"} ({client.emergency_contact_phone || "—"})</p>
                                <p className="text-sm text-muted-foreground"><span className="text-foreground/60">Aftercare:</span> {client.preferred_aftercare === "second_skin" ? "Second Skin" : "Ointment"}</p>
                                <p className="text-sm text-muted-foreground"><span className="text-foreground/60">Shirt Size:</span> {client.shirt_size || "Not set"}</p>
                            </div>
                            <div className="md:col-span-2 pt-3 border-t border-border space-y-2">
                                <p className="text-xs uppercase tracking-wider text-accent/70 flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5" /> Tattoo Personality</p>
                                {hasTattooPersonality(client) ? (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-2 text-sm text-muted-foreground">
                                        <p><span className="text-foreground/60">Styles:</span> {[...labelsFor(tattooStyleOptions, client.tattoo_styles), client.tattoo_styles_other].filter(Boolean).join(", ") || "Not set"}</p>
                                        <p><span className="text-foreground/60">Coverage goals:</span> {labelsFor(coverageGoalOptions, client.coverage_goals).join(", ") || "Not set"}</p>
                                        <p><span className="text-foreground/60">Open to random flash:</span> {labelFor(flashOptions, client.open_to_flash) || "Not set"}</p>
                                        <p><span className="text-foreground/60">Meaning:</span> {labelFor(meaningOptions, client.tattoo_meaning) || "Not set"}</p>
                                        <p><span className="text-foreground/60">Favorite placements:</span> {client.favorite_placements || "Not set"}</p>
                                        <p><span className="text-foreground/60">Avoid placements:</span> {client.avoid_placements || "Not set"}</p>
                                    </div>
                                ) : (
                                    <p className="text-sm text-muted-foreground">Not filled out yet.</p>
                                )}
                            </div>
                            <div className="md:col-span-2 pt-3 border-t border-border">
                                <p className="text-xs uppercase tracking-wider text-accent/70 mb-3">Account & Membership Controls</p>
                                <div className="flex flex-wrap gap-2">
                                    <Button size="sm" className="gap-2" onClick={() => navigate(`/messages?client=${encodeURIComponent(client.ownerId)}`)}><MessageCircle className="w-4 h-4" /> Message</Button>
                                    <Button size="sm" variant="outline" disabled={Boolean(busy)} onClick={() => run(`existing-${client.ownerId}`, () => updateDoc(doc(db, "users", client.ownerId), { existingClient: !accounts[client.ownerId]?.existingClient, updatedAt: serverTimestamp() }), "Existing-client access updated.")}>
                                        {accounts[client.ownerId]?.existingClient ? "Remove Existing-Client Access" : "Mark as Existing Client"}
                                    </Button>
                                    {memberships[client.ownerId]?.status === "active"
                                        ? <Button size="sm" variant="outline" className="text-destructive hover:text-destructive gap-2" disabled={busy} onClick={() => { if (window.confirm("Cancel this membership immediately? Stripe subscriptions will stop immediately.")) run(`membership-${client.ownerId}`, () => commerceService.adminCancelMembership(client.ownerId), "Membership cancelled."); }}><Crown className="w-4 h-4" /> Cancel Membership</Button>
                                        : <Button size="sm" variant="outline" className="gap-2" disabled={busy} onClick={() => run(`membership-${client.ownerId}`, () => commerceService.adminGiftMembership(client.ownerId), "Free membership gifted.")}><Gift className="w-4 h-4" /> Gift Free Membership</Button>}
                                    <Button size="sm" variant="outline" className="gap-2" disabled={busy} onClick={() => temporaryBan(client)}><Ban className="w-4 h-4" /> Temporary Ban</Button>
                                    <Button size="sm" variant="outline" className="text-destructive hover:text-destructive gap-2" disabled={busy} onClick={() => permanentBan(client)}><Ban className="w-4 h-4" /> Permanent Ban</Button>
                                    {accounts[client.ownerId]?.banType && accounts[client.ownerId]?.banType !== "none" && <Button size="sm" variant="outline" className="gap-2" disabled={busy} onClick={() => run(`ban-${client.ownerId}`, () => commerceService.setClientBan({ uid: client.ownerId, mode: "none" }), "Ban removed.")}><ShieldOff className="w-4 h-4" /> Remove Ban</Button>}
                                    <Button size="sm" variant="outline" className="text-destructive hover:text-destructive gap-2" disabled={busy} onClick={() => deleteAccount(client)}><Trash2 className="w-4 h-4" /> Delete Account</Button>
                                </div>
                                <p className="text-xs text-muted-foreground mt-2">Membership: {memberships[client.ownerId]?.status || "none"} · Ban: {accounts[client.ownerId]?.banType || "none"}</p>
                            </div>
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
}
