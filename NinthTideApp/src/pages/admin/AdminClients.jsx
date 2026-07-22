import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { ChevronDown, Loader2, Users, Mail, Phone, Cake } from "lucide-react";
import EmptyState from "@/components/EmptyState";

export default function AdminClients() {
    const [clients, setClients] = useState([]);
    const [loading, setLoading] = useState(true);
    const [expanded, setExpanded] = useState(null);

    useEffect(() => {
        const fetchClients = async () => {
            try {
                const data = await base44.entities.ClientProfile.list("-created_date", 50).catch(() => []);
                setClients(data || []);
            } catch (err) {
                // silent
            } finally {
                setLoading(false);
            }
        };
        fetchClients();
    }, []);

    if (loading) {
        return (
            <div className="flex items-center justify-center h-32">
                <Loader2 className="w-6 h-6 text-accent animate-spin" />
            </div>
        );
    }

    if (clients.length === 0) {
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
            {clients.map((client) => (
                <div key={client.id} className="bg-card border border-border rounded-xl overflow-hidden">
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
                                    <Cake className="w-3.5 h-3.5" /> {client.birthday ? new Date(client.birthday).toLocaleDateString() : "—"}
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
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
}