import React, { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { FileText, Loader2, Check, Printer, PenLine, ShieldCheck } from "lucide-react";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";

const consentSections = [
    {
        key: "acknowledged_risks",
        title: "General Tattoo Risks",
        text: "Tattooing involves the insertion of pigment into the dermis using needles. As with any procedure that breaks the skin, there are inherent risks including but not limited to pain, bleeding, swelling, scarring, and potential dissatisfaction with the final aesthetic result.",
    },
    {
        key: "acknowledged_infection",
        title: "Possible Infection",
        text: "Despite adherence to sterile procedures, there remains a risk of bacterial or viral infection. Signs of infection include excessive redness, swelling, pus, fever, or prolonged pain. Should any signs of infection occur, I agree to seek medical attention immediately.",
    },
    {
        key: "acknowledged_allergic",
        title: "Allergic Reactions",
        text: "Some individuals may experience allergic reactions to tattoo inks, pigments, topical anesthetics, or aftercare products. Reactions may occur immediately or develop over time. I understand that I should notify the artist of any known sensitivities.",
    },
    {
        key: "acknowledged_healing",
        title: "Healing Expectations",
        text: "Tattoo healing typically requires 2–4 weeks for surface healing and up to several months for complete dermal recovery. Proper aftercare is essential. The final appearance may differ from the initial result once fully healed, and touch-ups may be necessary.",
    },
    {
        key: "medical_disclosure",
        title: "Medical Disclosure",
        text: "I confirm that I have fully disclosed all relevant medical conditions, allergies, medications, and skin conditions that may affect the tattooing process or healing. I understand that withholding medical information may increase risks and compromise results.",
    },
    {
        key: "photography_consent",
        title: "Photography Consent",
        text: "I consent to Drowned God Studio photographing my tattoo for portfolio, social media, and promotional purposes. I understand these images may be displayed publicly and used in marketing materials.",
    },
    {
        key: "age_verified",
        title: "Age Verification",
        text: "I confirm that I am at least 18 years of age. I understand that Drowned God Studio does not tattoo minors under any circumstances and that valid identification may be required.",
    },
    {
        key: "liability_acknowledged",
        title: "Liability Waiver",
        text: "I release Drowned God Studio, its artists, and staff from any and all liability for complications, infections, allergic reactions, or dissatisfaction resulting from the tattoo procedure, provided that the studio has followed standard sanitation and safety procedures. I accept full responsibility for proper aftercare.",
    },
];

export default function ConsentForm() {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [printing, setPrinting] = useState(false);
    const [profile, setProfile] = useState(null);
    const [existingId, setExistingId] = useState(null);
    const [saved, setSaved] = useState(false);
    const printRef = useRef(null);

    const [form, setForm] = useState({
        acknowledged_risks: false,
        acknowledged_infection: false,
        acknowledged_allergic: false,
        acknowledged_healing: false,
        medical_disclosure: "",
        photography_consent: false,
        age_verified: false,
        liability_acknowledged: false,
        client_signature: "",
        signature_date: new Date().toISOString().split("T")[0],
        artist_signature: "",
    });

    useEffect(() => {
        const fetchData = async () => {
            try {
                const [profiles, forms] = await Promise.all([
                    base44.entities.ClientProfile.filter({}),
                    base44.entities.ConsentForm.filter({}),
                ]);
                if (profiles?.[0]) setProfile(profiles[0]);
                if (forms?.[0]) {
                    setExistingId(forms[0].id);
                    setForm((prev) => ({ ...prev, ...forms[0] }));
                    setSaved(true);
                }
            } catch (err) {
                // silent
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    const update = (field, value) => {
        setForm((prev) => ({ ...prev, [field]: value }));
        setSaved(false);
    };

    const allChecked =
        form.acknowledged_risks &&
        form.acknowledged_infection &&
        form.acknowledged_allergic &&
        form.acknowledged_healing &&
        form.photography_consent &&
        form.age_verified &&
        form.liability_acknowledged;

    const canSave = allChecked && form.client_signature && form.signature_date;

    const handleSave = async () => {
        setSaving(true);
        try {
            const payload = {
                ...form,
                client_name: profile ? `${profile.first_name} ${profile.last_name}` : form.client_signature,
                client_email: profile?.email || "",
                client_phone: profile?.phone_number || "",
                client_birthday: profile?.birthday || "",
                client_address: profile?.home_address || "",
                allergies: profile?.allergies || "",
                medications: profile?.current_medications || "",
            };
            if (existingId) {
                await base44.entities.ConsentForm.update(existingId, payload);
            } else {
                const result = await base44.entities.ConsentForm.create(payload);
                setExistingId(result.id);
            }
            setSaved(true);
        } catch (err) {
            // silent
        } finally {
            setSaving(false);
        }
    };

    const handlePrint = async () => {
        if (!printRef.current) return;
        setPrinting(true);
        try {
            const canvas = await html2canvas(printRef.current, {
                scale: 2,
                backgroundColor: "#ffffff",
                useCORS: true,
                logging: false,
            });
            const imgData = canvas.toDataURL("image/png");
            const pdf = new jsPDF("p", "mm", "a4");
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
            pdf.addImage(imgData, "PNG", 0, 0, pdfWidth, pdfHeight);
            pdf.save("Drowned-God-Studio-Consent-Form.pdf");
        } catch (err) {
            // silent
        } finally {
            setPrinting(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-full min-h-[400px]">
                <div className="w-8 h-8 border-2 border-accent/20 border-t-accent rounded-full animate-spin" />
            </div>
        );
    }

    const clientName = profile ? `${profile.first_name} ${profile.last_name}` : "";

    return (
        <div className="p-6 md:p-10 max-w-4xl mx-auto">
            <div className="mb-8 animate-fade-in">
                <div className="flex items-center gap-2 mb-2">
                    <div className="w-8 h-px bg-accent/50" />
                    <span className="text-xs tracking-[0.25em] uppercase text-accent/70">Legal</span>
                </div>
                <h1 className="font-heading text-3xl md:text-4xl font-medium tracking-tight">Digital Consent Form</h1>
                <p className="mt-2 text-muted-foreground text-sm md:text-base">
                    Please review each section carefully. Your electronic signature confirms your understanding and acceptance.
                </p>
            </div>

            {saved && (
                <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 mb-6 flex items-center gap-3 animate-fade-in">
                    <ShieldCheck className="w-5 h-5 text-primary shrink-0" />
                    <p className="text-sm text-foreground">Your consent form has been saved and is permanently on file.</p>
                </div>
            )}

            <div className="space-y-4 mb-8">
                {consentSections.map((section) => (
                    <div key={section.key} className="bg-card border border-border rounded-xl p-5 animate-fade-in">
                        <div className="flex items-start gap-4">
                            <div className="pt-0.5">
                                <Checkbox
                                    id={section.key}
                                    checked={form[section.key] || false}
                                    onCheckedChange={(checked) => update(section.key, checked)}
                                />
                            </div>
                            <div className="flex-1 min-w-0">
                                <label htmlFor={section.key} className="cursor-pointer">
                                    <h3 className="font-heading text-lg text-foreground mb-1">{section.title}</h3>
                                </label>
                                <p className="text-sm text-muted-foreground leading-relaxed">{section.text}</p>
                                {section.key === "medical_disclosure" && (
                                    <Textarea
                                        className="mt-3"
                                        placeholder="Disclose any medical conditions, allergies, or medications relevant to your tattoo procedure..."
                                        value={form.medical_disclosure}
                                        onChange={(e) => update("medical_disclosure", e.target.value)}
                                    />
                                )}
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            <div className="bg-card border border-border rounded-xl p-6 mb-6">
                <h3 className="font-heading text-lg mb-4 flex items-center gap-2">
                    <PenLine className="w-4 h-4 text-accent" /> Electronic Signature
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label className="text-xs uppercase tracking-wider text-muted-foreground">Client Signature (Full Name)</Label>
                        <Input
                            value={form.client_signature}
                            onChange={(e) => update("client_signature", e.target.value)}
                            className="h-11 font-heading text-lg"
                            placeholder="Type your full legal name"
                            defaultValue={clientName}
                        />
                    </div>
                    <div className="space-y-2">
                        <Label className="text-xs uppercase tracking-wider text-muted-foreground">Date</Label>
                        <Input
                            type="date"
                            value={form.signature_date}
                            onChange={(e) => update("signature_date", e.target.value)}
                            className="h-11"
                        />
                    </div>
                </div>
                <div className="mt-4 pt-4 border-t border-border">
                    <Label className="text-xs uppercase tracking-wider text-muted-foreground">Artist Signature (Studio Use)</Label>
                    <Input
                        value={form.artist_signature || ""}
                        onChange={(e) => update("artist_signature", e.target.value)}
                        className="h-11 mt-2"
                        placeholder="To be signed by the artist"
                    />
                </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
                <Button onClick={handleSave} disabled={!canSave || saving} className="flex-1 h-12 gap-2">
                    {saving ? (
                        <>
                            <Loader2 className="w-4 h-4 animate-spin" /> Saving...
                        </>
                    ) : saved ? (
                        <>
                            <Check className="w-4 h-4" /> Saved
                        </>
                    ) : (
                        "Save Consent Form"
                    )}
                </Button>
                <Button onClick={handlePrint} variant="outline" disabled={printing || !canSave} className="flex-1 h-12 gap-2">
                    {printing ? (
                        <>
                            <Loader2 className="w-4 h-4 animate-spin" /> Generating PDF...
                        </>
                    ) : (
                        <>
                            <Printer className="w-4 h-4" /> Print Consent Form
                        </>
                    )}
                </Button>
            </div>

            {!canSave && (
                <p className="text-xs text-muted-foreground mt-3 text-center">
                    Please acknowledge all sections and provide your signature to save.
                </p>
            )}

            {/* Hidden print layout */}
            <div
                ref={printRef}
                style={{
                    position: "fixed",
                    left: "-10000px",
                    top: 0,
                    width: "794px",
                    background: "#ffffff",
                    padding: "60px",
                    color: "#111111",
                    fontFamily: "Georgia, serif",
                }}
            >
                <div style={{ textAlign: "center", borderBottom: "2px solid #c4a053", paddingBottom: "20px", marginBottom: "30px" }}>
                    <div style={{ fontSize: "28px", letterSpacing: "4px", fontWeight: 600, color: "#111" }}>DROWNED GOD</div>
                    <div style={{ fontSize: "11px", letterSpacing: "6px", color: "#c4a053", textTransform: "uppercase", marginTop: "4px" }}>Studio</div>
                    <div style={{ fontSize: "14px", color: "#666", marginTop: "12px", textTransform: "uppercase", letterSpacing: "2px" }}>
                        Consent & Waiver Form
                    </div>
                </div>

                <div style={{ fontSize: "12px", color: "#666", marginBottom: "20px" }}>
                    Date: {form.signature_date || new Date().toLocaleDateString()}
                </div>

                <div style={{ marginBottom: "24px" }}>
                    <div style={{ fontSize: "13px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", borderBottom: "1px solid #ddd", paddingBottom: "6px", marginBottom: "12px" }}>Client Information</div>
                    <div style={{ fontSize: "12px", lineHeight: "2.2", color: "#222" }}>
                        <div><strong>Name:</strong> {clientName || form.client_signature}</div>
                        <div><strong>Email:</strong> {profile?.email || "—"}</div>
                        <div><strong>Phone:</strong> {profile?.phone_number || "—"}</div>
                        <div><strong>Date of Birth:</strong> {profile?.birthday || "—"}</div>
                        <div><strong>Address:</strong> {profile?.home_address || "—"}</div>
                    </div>
                </div>

                <div style={{ marginBottom: "24px" }}>
                    <div style={{ fontSize: "13px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", borderBottom: "1px solid #ddd", paddingBottom: "6px", marginBottom: "12px" }}>Medical Information</div>
                    <div style={{ fontSize: "12px", lineHeight: "2.2", color: "#222" }}>
                        <div><strong>Allergies:</strong> {profile?.allergies || "None disclosed"}</div>
                        <div><strong>Current Medications:</strong> {profile?.current_medications || "None disclosed"}</div>
                        <div><strong>Medical Disclosure:</strong> {form.medical_disclosure || "None provided"}</div>
                    </div>
                </div>

                <div style={{ marginBottom: "24px" }}>
                    <div style={{ fontSize: "13px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", borderBottom: "1px solid #ddd", paddingBottom: "6px", marginBottom: "12px" }}>Acknowledgements</div>
                    {consentSections.map((s) => (
                        <div key={s.key} style={{ fontSize: "11px", lineHeight: "1.8", color: "#333", marginBottom: "10px" }}>
                            <strong>{form[s.key] ? "☑" : "☐"} {s.title}:</strong> {s.text}
                        </div>
                    ))}
                </div>

                <div style={{ marginTop: "40px", display: "flex", justifyContent: "space-between", gap: "40px" }}>
                    <div style={{ flex: 1 }}>
                        <div style={{ borderBottom: "1px solid #333", paddingBottom: "4px", marginBottom: "4px", minHeight: "30px", fontFamily: "Georgia, serif", fontSize: "18px", fontStyle: "italic" }}>
                            {form.client_signature || ""}
                        </div>
                        <div style={{ fontSize: "10px", color: "#666", textTransform: "uppercase", letterSpacing: "1px" }}>Client Signature</div>
                        <div style={{ fontSize: "10px", color: "#666", marginTop: "4px" }}>Date: {form.signature_date || ""}</div>
                    </div>
                    <div style={{ flex: 1 }}>
                        <div style={{ borderBottom: "1px solid #333", paddingBottom: "4px", marginBottom: "4px", minHeight: "30px" }}>
                            {form.artist_signature || ""}
                        </div>
                        <div style={{ fontSize: "10px", color: "#666", textTransform: "uppercase", letterSpacing: "1px" }}>Artist Signature</div>
                        <div style={{ fontSize: "10px", color: "#666", marginTop: "4px" }}>Date: ____________</div>
                    </div>
                </div>
            </div>
        </div>
    );
}