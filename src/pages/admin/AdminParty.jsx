import { useEffect, useMemo, useState } from "react";
import { Award, CalendarDays, Gift, Loader2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dataService } from "@/services/dataService";
import { partyService } from "@/services/partyService";
import ImageUploader from "@/components/ImageUploader";
import { retainedAmount } from "@/lib/payments";

const money = (cents) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format((Number(cents) || 0) / 100);

export default function AdminParty() {
    const [clients, setClients] = useState([]);
    const [rsvps, setRsvps] = useState([]);
    const [suggestions, setSuggestions] = useState([]);
    const [contributions, setContributions] = useState([]);
    const [form, setForm] = useState({ ownerId: "", title: "Tattoo Party Attendee", category: "party", icon: "✦", imageUrl: "" });
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState("");
    const [partySettings, setPartySettings] = useState({ status: "active" });
    const [cancelReason, setCancelReason] = useState("");

    useEffect(() => {
        dataService.entities.ClientProfile.list("first_name", 200).then(setClients).catch(() => setClients([]));
        const unsubscribers = [
            partyService.subscribeRsvps(setRsvps, () => {}),
            partyService.subscribeDateSuggestions(setSuggestions, () => {}),
            partyService.subscribeContributions(setContributions, () => {}),
            partyService.subscribeSettings(setPartySettings, () => {}),
        ];
        return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
    }, []);

    const paid = contributions.filter((item) => retainedAmount(item) > 0);
    const total = paid.reduce((sum, item) => sum + retainedAmount(item), 0);
    const selectedClient = clients.find((item) => item.ownerId === form.ownerId);
    const attending = useMemo(() => rsvps.filter((item) => item.status === "attending"), [rsvps]);

    const award = async () => {
        if (!form.ownerId || !form.title.trim()) return;
        setSaving(true);
        setMessage("");
        try {
            const memberName = selectedClient ? [selectedClient.first_name, selectedClient.last_name].filter(Boolean).join(" ") : "Member";
            await partyService.awardRelic({ ...form, memberName });
            setMessage(`Relic awarded to ${memberName}.`);
        } catch (error) {
            setMessage(error.message || "Unable to award relic.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-5">
            <div className="grid sm:grid-cols-3 gap-4">
                <div className="bg-card border border-border rounded-xl p-4"><Gift className="w-4 h-4 text-accent mb-2" /><p className="font-heading text-2xl">{money(total)}</p><p className="text-xs text-muted-foreground">of $450 party pool</p></div>
                <div className="bg-card border border-border rounded-xl p-4"><Users className="w-4 h-4 text-primary mb-2" /><p className="font-heading text-2xl">{attending.length}</p><p className="text-xs text-muted-foreground">attending</p></div>
                <div className="bg-card border border-border rounded-xl p-4"><CalendarDays className="w-4 h-4 text-accent mb-2" /><p className="font-heading text-2xl">{suggestions.length}</p><p className="text-xs text-muted-foreground">date suggestions</p></div>
            </div>

            <section className="bg-card border border-border rounded-xl p-5">
                <h3 className="font-heading text-xl mb-2">Party Status</h3>
                <p className="text-sm text-muted-foreground mb-3">Current status: <span className="capitalize text-foreground">{partySettings.status || "active"}</span></p>
                <div className="flex flex-col sm:flex-row gap-2">
                    <Input value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} placeholder="Cancellation message for members" />
                    {partySettings.status === "cancelled"
                        ? <Button onClick={() => partyService.setPartyStatus({ status: "active" })}>Reopen Party</Button>
                        : <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => { if (window.confirm("Cancel the upcoming Tattoo Party?")) partyService.setPartyStatus({ status: "cancelled", reason: cancelReason }); }}>Cancel Party</Button>}
                </div>
            </section>

            <section className="bg-card border border-border rounded-xl p-5">
                <h3 className="font-heading text-xl mb-4 flex items-center gap-2"><Award className="w-5 h-5 text-accent" /> Award a Relic</h3>
                <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3">
                    <select value={form.ownerId} onChange={(event) => setForm((current) => ({ ...current, ownerId: event.target.value }))} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
                        <option value="">Select member</option>
                        {clients.map((client) => <option key={client.id} value={client.ownerId}>{[client.first_name, client.last_name].filter(Boolean).join(" ") || client.email || client.ownerId}</option>)}
                    </select>
                    <Input value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} placeholder="Badge title" />
                    <select value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
                        <option value="party">Party Attendance</option>
                        <option value="promo">Promo Deal</option>
                        <option value="holiday">Holiday Promo</option>
                    </select>
                    <div className="flex gap-2"><Input value={form.icon} onChange={(event) => setForm((current) => ({ ...current, icon: event.target.value }))} className="w-16" maxLength={4} /><Button onClick={award} disabled={saving || !form.ownerId}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Award"}</Button></div>
                </div>
                <div className="mt-4 flex items-center gap-4">
                    {form.imageUrl && <img src={form.imageUrl} alt="Relic preview" className="w-20 h-20 rounded-full object-cover border border-accent/30" />}
                    <ImageUploader category="relic-images" label={form.imageUrl ? "Change Relic Image" : "Upload Relic Image"} onUpload={(imageUrl) => setForm((current) => ({ ...current, imageUrl }))} />
                    <p className="text-xs text-muted-foreground">Optional. The icon remains the fallback when no image is uploaded.</p>
                </div>
                {message && <p className="text-sm mt-3 text-muted-foreground">{message}</p>}
            </section>

            <div className="grid md:grid-cols-2 gap-5">
                <section className="bg-card border border-border rounded-xl p-5"><h3 className="font-heading text-lg mb-3">Attendance</h3>{rsvps.length ? rsvps.map((item) => <div key={item.id} className="flex justify-between py-2 border-b border-border last:border-0 text-sm"><span>{item.memberName}</span><span className="capitalize text-muted-foreground">{item.status.replace("_", " ")}</span></div>) : <p className="text-sm text-muted-foreground">No RSVPs yet.</p>}</section>
                <section className="bg-card border border-border rounded-xl p-5"><h3 className="font-heading text-lg mb-3">Suggested Dates</h3>{suggestions.length ? suggestions.map((item) => <div key={item.id} className="flex justify-between py-2 border-b border-border last:border-0 text-sm"><span>{new Date(`${item.date}T12:00:00`).toLocaleDateString()}</span><span className="text-muted-foreground">{item.memberName}</span></div>) : <p className="text-sm text-muted-foreground">No dates suggested yet.</p>}</section>
            </div>
        </div>
    );
}
