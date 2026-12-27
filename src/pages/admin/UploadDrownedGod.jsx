import React, { useCallback, useEffect, useState } from "react";
import { dataService as base44 } from "@/services/dataService";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Check, ImagePlus, Trash2, X } from "lucide-react";
import ImageUploader from "@/components/ImageUploader";

export default function UploadDrownedGod() {
    const [form, setForm] = useState({
        finished_image_url: "",
        healed_image_url: "",
        completion_date: "",
        notes: "",
        client_name: "",
    });
    const [saving, setSaving] = useState(false);
    const [success, setSuccess] = useState(false);
    const [tattoos, setTattoos] = useState([]);
    const [deletingId, setDeletingId] = useState("");
    const [error, setError] = useState("");

    const loadTattoos = useCallback(async () => {
        try {
            setTattoos(await base44.entities.DrownedGodTattoo.list("-created_date", 100));
        } catch (reason) {
            setError(reason.message || "Unable to load the public gallery.");
        }
    }, []);

    useEffect(() => {
        loadTattoos();
    }, [loadTattoos]);

    const update = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

    const handleSubmit = async () => {
        if (!form.finished_image_url || !form.completion_date) return;
        setSaving(true);
        setError("");
        try {
            await base44.entities.DrownedGodTattoo.create(form);
            await loadTattoos();
            setSuccess(true);
            setForm({ finished_image_url: "", healed_image_url: "", completion_date: "", notes: "", client_name: "" });
            setTimeout(() => setSuccess(false), 4000);
        } catch (err) {
            setError(err.message || "Unable to save the tattoo.");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (tattoo) => {
        const label = tattoo.client_name ? `the tattoo for ${tattoo.client_name}` : "this public tattoo";
        if (!window.confirm(`Remove ${label} from every client's Drowned God Tattoos gallery?`)) return;
        setDeletingId(tattoo.id);
        setError("");
        try {
            await base44.entities.DrownedGodTattoo.delete(tattoo.id);
            setTattoos((current) => current.filter((item) => item.id !== tattoo.id));
        } catch (reason) {
            setError(reason.message || "Unable to remove the tattoo.");
        } finally {
            setDeletingId("");
        }
    };

    return (
        <div className="max-w-4xl">
            {success && (
                <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 mb-6 flex items-center gap-3 animate-fade-in">
                    <Check className="w-5 h-5 text-primary" />
                    <p className="text-sm text-foreground">Tattoo uploaded to Drowned God gallery.</p>
                </div>
            )}

            {error && <p className="mb-5 p-3 rounded-lg border border-destructive/30 bg-destructive/5 text-sm text-destructive">{error}</p>}

            <div className="bg-card border border-border rounded-xl p-6 space-y-5 max-w-xl">
                <div className="flex items-center gap-2 mb-2">
                    <ImagePlus className="w-4 h-4 text-accent" />
                    <h3 className="font-heading text-lg">Upload Drowned God Tattoo</h3>
                </div>

                <div className="space-y-2">
                    <Label className="text-xs uppercase tracking-wider text-muted-foreground">Finished Tattoo</Label>
                    {form.finished_image_url ? (
                        <div className="relative">
                            <img src={form.finished_image_url} alt="Finished" className="w-full h-48 object-cover rounded-lg border border-border" />
                            <button
                                onClick={() => update("finished_image_url", "")}
                                className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    ) : (
                        <ImageUploader onUpload={(url) => update("finished_image_url", url)} label="Upload finished tattoo" variant="grid" />
                    )}
                </div>

                <div className="space-y-2">
                    <Label className="text-xs uppercase tracking-wider text-muted-foreground">Healed Tattoo (Optional)</Label>
                    {form.healed_image_url ? (
                        <div className="relative">
                            <img src={form.healed_image_url} alt="Healed" className="w-full h-48 object-cover rounded-lg border border-border" />
                            <button
                                onClick={() => update("healed_image_url", "")}
                                className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    ) : (
                        <ImageUploader onUpload={(url) => update("healed_image_url", url)} label="Upload healed photo" variant="grid" />
                    )}
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                        <Label className="text-xs uppercase tracking-wider text-muted-foreground">Completion Date</Label>
                        <Input type="date" value={form.completion_date} onChange={(e) => update("completion_date", e.target.value)} className="h-10" />
                    </div>
                    <div className="space-y-1.5">
                        <Label className="text-xs uppercase tracking-wider text-muted-foreground">Client Name</Label>
                        <Input value={form.client_name} onChange={(e) => update("client_name", e.target.value)} className="h-10" placeholder="Client name" />
                    </div>
                </div>

                <div className="space-y-1.5">
                    <Label className="text-xs uppercase tracking-wider text-muted-foreground">Notes (Optional)</Label>
                    <Textarea value={form.notes} onChange={(e) => update("notes", e.target.value)} placeholder="Placement, style, details..." className="min-h-[60px]" />
                </div>

                <Button onClick={handleSubmit} disabled={!form.finished_image_url || !form.completion_date || saving} className="w-full h-11 gap-2">
                    {saving ? (
                        <>
                            <Loader2 className="w-4 h-4 animate-spin" /> Uploading...
                        </>
                    ) : (
                        <>
                            <Check className="w-4 h-4" /> Save Tattoo Record
                        </>
                    )}
                </Button>
            </div>

            <section className="mt-6 bg-card border border-border rounded-xl p-6">
                <div className="flex items-center justify-between gap-3 mb-4">
                    <div>
                        <h3 className="font-heading text-lg">Public Drowned God Tattoos</h3>
                        <p className="text-xs text-muted-foreground mt-1">Removing a tattoo hides it from all client galleries.</p>
                    </div>
                    <span className="text-xs text-muted-foreground">{tattoos.length} public</span>
                </div>
                {tattoos.length ? (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {tattoos.map((tattoo) => (
                            <article key={tattoo.id} className="rounded-xl overflow-hidden border border-border bg-muted/20">
                                <img src={tattoo.finished_image_url} alt={tattoo.notes || "Drowned God tattoo"} className="w-full aspect-square object-cover" />
                                <div className="p-3">
                                    <p className="text-sm font-medium truncate">{tattoo.client_name || "Drowned God Tattoo"}</p>
                                    <p className="text-xs text-muted-foreground mt-1">{tattoo.completion_date || "No completion date"}</p>
                                    <Button variant="outline" size="sm" className="w-full mt-3 gap-2 text-destructive hover:text-destructive" disabled={deletingId === tattoo.id} onClick={() => handleDelete(tattoo)}>
                                        {deletingId === tattoo.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                                        Remove Public Tattoo
                                    </Button>
                                </div>
                            </article>
                        ))}
                    </div>
                ) : (
                    <p className="text-sm text-muted-foreground py-6 text-center">No public Drowned God tattoos have been uploaded.</p>
                )}
            </section>
        </div>
    );
}
