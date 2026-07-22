import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, Check, Send, Calendar, Globe, Crown, Users } from "lucide-react";

const audiences = [
    { value: "everyone", label: "Everyone", icon: Globe },
    { value: "members_only", label: "Members Only", icon: Crown },
    { value: "existing_clients", label: "Existing Clients", icon: Users },
];

export default function CreateAvailability() {
    const [form, setForm] = useState({
        date: "",
        time: "",
        estimated_hours: 2,
        description: "",
        audience: "everyone",
    });
    const [sendNotification, setSendNotification] = useState(true);
    const [saving, setSaving] = useState(false);
    const [success, setSuccess] = useState(false);

    const update = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

    const handleSubmit = async () => {
        if (!form.date || !form.time) return;
        setSaving(true);
        try {
            await base44.entities.Appointment.create({ ...form, status: "available" });
            if (sendNotification) {
                await base44.entities.Notification.create({
                    title: "Unexpected Opening Available",
                    body: `Drowned God Studio has an opening on ${new Date(form.date).toLocaleDateString("en-US", { month: "long", day: "numeric" })} at ${form.time}. Tap to reserve.`,
                    type: "appointment",
                    audience: form.audience,
                });
            }
            setSuccess(true);
            setForm({ date: "", time: "", estimated_hours: 2, description: "", audience: "everyone" });
            setTimeout(() => setSuccess(false), 4000);
        } catch (err) {
            // silent
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="max-w-xl">
            {success && (
                <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 mb-6 flex items-center gap-3 animate-fade-in">
                    <Check className="w-5 h-5 text-primary" />
                    <p className="text-sm text-foreground">Availability created{sendNotification ? " and notification sent" : ""}.</p>
                </div>
            )}

            <div className="bg-card border border-border rounded-xl p-6 space-y-5">
                <div className="flex items-center gap-2 mb-2">
                    <Calendar className="w-4 h-4 text-accent" />
                    <h3 className="font-heading text-lg">Create Availability</h3>
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                        <Label className="text-xs uppercase tracking-wider text-muted-foreground">Date</Label>
                        <Input type="date" value={form.date} onChange={(e) => update("date", e.target.value)} className="h-10" />
                    </div>
                    <div className="space-y-1.5">
                        <Label className="text-xs uppercase tracking-wider text-muted-foreground">Time</Label>
                        <Input type="time" value={form.time} onChange={(e) => update("time", e.target.value)} className="h-10" />
                    </div>
                </div>

                <div className="space-y-1.5">
                    <Label className="text-xs uppercase tracking-wider text-muted-foreground">Estimated Hours</Label>
                    <Input
                        type="number"
                        min="0.5"
                        step="0.5"
                        value={form.estimated_hours}
                        onChange={(e) => update("estimated_hours", parseFloat(e.target.value) || 0)}
                        className="h-10"
                    />
                </div>

                <div className="space-y-1.5">
                    <Label className="text-xs uppercase tracking-wider text-muted-foreground">Description (Optional)</Label>
                    <Textarea
                        value={form.description}
                        onChange={(e) => update("description", e.target.value)}
                        placeholder="Details about the opening..."
                        className="min-h-[60px]"
                    />
                </div>

                <div className="space-y-2">
                    <Label className="text-xs uppercase tracking-wider text-muted-foreground">Audience</Label>
                    <div className="grid grid-cols-3 gap-2">
                        {audiences.map((aud) => (
                            <button
                                key={aud.value}
                                type="button"
                                onClick={() => update("audience", aud.value)}
                                className={`flex flex-col items-center gap-1.5 p-3 rounded-lg border transition-all ${form.audience === aud.value
                                        ? "border-primary bg-primary/5"
                                        : "border-border hover:border-muted-foreground/30"
                                    }`}
                            >
                                <aud.icon className={`w-4 h-4 ${form.audience === aud.value ? "text-primary" : "text-muted-foreground"}`} />
                                <span className="text-xs font-medium">{aud.label}</span>
                            </button>
                        ))}
                    </div>
                </div>

                <div className="flex items-center gap-3 pt-2 border-t border-border">
                    <Checkbox id="notify" checked={sendNotification} onCheckedChange={setSendNotification} />
                    <label htmlFor="notify" className="text-sm text-muted-foreground cursor-pointer select-none flex items-center gap-1.5">
                        <Send className="w-3.5 h-3.5" />
                        Send push notification to clients
                    </label>
                </div>

                <Button onClick={handleSubmit} disabled={!form.date || !form.time || saving} className="w-full h-11 gap-2">
                    {saving ? (
                        <>
                            <Loader2 className="w-4 h-4 animate-spin" /> Creating...
                        </>
                    ) : (
                        <>
                            <Calendar className="w-4 h-4" /> Create Availability
                        </>
                    )}
                </Button>
            </div>
        </div>
    );
}