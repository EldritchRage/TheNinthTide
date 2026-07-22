import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
    ChevronLeft,
    ChevronRight,
    Loader2,
    Check,
    User,
    Share2,
    HeartPulse,
    Phone,
    Palette,
} from "lucide-react";
import StudioLogo from "@/components/StudioLogo";

const stepMeta = [
    { title: "Personal Information", icon: User, description: "Tell us who you are" },
    { title: "Social Media", icon: Share2, description: "Optional — connect your profiles" },
    { title: "Medical Information", icon: HeartPulse, description: "Kept strictly confidential" },
    { title: "Emergency Contact", icon: Phone, description: "Who we should reach in case of emergency" },
    { title: "Preferences & Merch", icon: Palette, description: "Your aftercare and sizing preferences" },
];

function FormField({ label, required, children, hint }) {
    return (
        <div className="space-y-1.5">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                {label} {required && <span className="text-accent">*</span>}
            </Label>
            {children}
            {hint && <p className="text-xs text-muted-foreground/50">{hint}</p>}
        </div>
    );
}

export default function Onboarding() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [step, setStep] = useState(0);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [data, setData] = useState({
        first_name: "",
        last_name: "",
        birthday: "",
        phone_number: "",
        email: "",
        home_address: "",
        instagram: "",
        facebook: "",
        tiktok: "",
        allergies: "",
        skin_conditions: "",
        blood_conditions: "",
        current_medications: "",
        emergency_contact_name: "",
        emergency_contact_phone: "",
        preferred_aftercare: "second_skin",
        shirt_size: "",
    });

    useEffect(() => {
        if (user?.email) {
            setData((prev) => ({ ...prev, email: user.email }));
        }
    }, [user]);

    const update = (field, value) => setData((prev) => ({ ...prev, [field]: value }));

    const validateStep = () => {
        if (step === 0) {
            return data.first_name && data.last_name && data.phone_number && data.email;
        }
        return true;
    };

    const handleNext = () => {
        if (!validateStep()) {
            setError("Please fill in all required fields.");
            return;
        }
        setError("");
        if (step < stepMeta.length - 1) setStep(step + 1);
    };

    const handleBack = () => {
        setError("");
        if (step > 0) setStep(step - 1);
    };

    const handleSubmit = async () => {
        setSaving(true);
        setError("");
        try {
            await base44.entities.ClientProfile.create(data);
            window.location.href = "/";
        } catch (err) {
            setError(err.message || "Failed to save your profile. Please try again.");
        } finally {
            setSaving(false);
        }
    };

    const renderStep = () => {
        switch (step) {
            case 0:
                return (
                    <div className="space-y-5 animate-fade-in">
                        <div className="grid grid-cols-2 gap-4">
                            <FormField label="First Name" required>
                                <Input value={data.first_name} onChange={(e) => update("first_name", e.target.value)} className="h-11" />
                            </FormField>
                            <FormField label="Last Name" required>
                                <Input value={data.last_name} onChange={(e) => update("last_name", e.target.value)} className="h-11" />
                            </FormField>
                        </div>
                        <FormField label="Birthday">
                            <Input type="date" value={data.birthday} onChange={(e) => update("birthday", e.target.value)} className="h-11" />
                        </FormField>
                        <FormField label="Phone Number" required>
                            <Input type="tel" value={data.phone_number} onChange={(e) => update("phone_number", e.target.value)} className="h-11" placeholder="(555) 000-0000" />
                        </FormField>
                        <FormField label="Email Address" required>
                            <Input type="email" value={data.email} onChange={(e) => update("email", e.target.value)} className="h-11" placeholder="you@example.com" />
                        </FormField>
                        <FormField label="Home Address">
                            <Textarea value={data.home_address} onChange={(e) => update("home_address", e.target.value)} placeholder="Street, City, State, ZIP" />
                        </FormField>
                    </div>
                );
            case 1:
                return (
                    <div className="space-y-5 animate-fade-in">
                        <FormField label="Instagram" hint="Optional">
                            <Input value={data.instagram} onChange={(e) => update("instagram", e.target.value)} className="h-11" placeholder="@username" />
                        </FormField>
                        <FormField label="Facebook" hint="Optional">
                            <Input value={data.facebook} onChange={(e) => update("facebook", e.target.value)} className="h-11" placeholder="Profile name or URL" />
                        </FormField>
                        <FormField label="TikTok" hint="Optional">
                            <Input value={data.tiktok} onChange={(e) => update("tiktok", e.target.value)} className="h-11" placeholder="@username" />
                        </FormField>
                    </div>
                );
            case 2:
                return (
                    <div className="space-y-5 animate-fade-in">
                        <FormField label="Allergies" hint="Include latex, metals, adhesives, etc.">
                            <Textarea value={data.allergies} onChange={(e) => update("allergies", e.target.value)} placeholder="List any known allergies, or 'None'" />
                        </FormField>
                        <FormField label="Skin Conditions">
                            <Textarea value={data.skin_conditions} onChange={(e) => update("skin_conditions", e.target.value)} placeholder="Eczema, psoriasis, keloiding, etc." />
                        </FormField>
                        <FormField label="Blood Conditions">
                            <Input value={data.blood_conditions} onChange={(e) => update("blood_conditions", e.target.value)} className="h-11" placeholder="Hemophilia, diabetes, etc." />
                        </FormField>
                        <FormField label="Current Medications">
                            <Textarea value={data.current_medications} onChange={(e) => update("current_medications", e.target.value)} placeholder="Blood thinners, immunosuppressants, etc." />
                        </FormField>
                    </div>
                );
            case 3:
                return (
                    <div className="space-y-5 animate-fade-in">
                        <FormField label="Emergency Contact Name">
                            <Input value={data.emergency_contact_name} onChange={(e) => update("emergency_contact_name", e.target.value)} className="h-11" placeholder="Full name" />
                        </FormField>
                        <FormField label="Emergency Contact Phone Number">
                            <Input type="tel" value={data.emergency_contact_phone} onChange={(e) => update("emergency_contact_phone", e.target.value)} className="h-11" placeholder="(555) 000-0000" />
                        </FormField>
                    </div>
                );
            case 4:
                return (
                    <div className="space-y-6 animate-fade-in">
                        <FormField label="Preferred Aftercare">
                            <div className="grid grid-cols-2 gap-4">
                                {[
                                    { value: "second_skin", label: "Second Skin", desc: "Protective film barrier" },
                                    { value: "ointment", label: "Ointment", desc: "Traditional healing balm" },
                                ].map((opt) => (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() => update("preferred_aftercare", opt.value)}
                                        className={`p-5 rounded-xl border text-left transition-all duration-200 ${data.preferred_aftercare === opt.value
                                                ? "border-primary bg-primary/5"
                                                : "border-border hover:border-muted-foreground/30"
                                            }`}
                                    >
                                        <div className="font-heading text-lg">{opt.label}</div>
                                        <p className="text-xs text-muted-foreground mt-1">{opt.desc}</p>
                                    </button>
                                ))}
                            </div>
                        </FormField>
                        <FormField label="Shirt Size">
                            <div className="flex flex-wrap gap-2">
                                {["XS", "S", "M", "L", "XL", "2XL", "3XL"].map((size) => (
                                    <button
                                        key={size}
                                        type="button"
                                        onClick={() => update("shirt_size", size)}
                                        className={`px-5 py-2.5 rounded-lg border text-sm font-medium transition-all ${data.shirt_size === size
                                                ? "border-primary bg-primary/10 text-primary"
                                                : "border-border text-muted-foreground hover:border-muted-foreground/30"
                                            }`}
                                    >
                                        {size}
                                    </button>
                                ))}
                            </div>
                        </FormField>
                    </div>
                );
            default:
                return null;
        }
    };

    return (
        <div className="min-h-screen bg-background flex flex-col items-center px-4 py-8 relative overflow-hidden">
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[500px] bg-primary/5 rounded-full blur-[120px] pointer-events-none" />
            <div className="absolute bottom-0 right-0 w-[400px] h-[400px] bg-accent/5 rounded-full blur-[100px] pointer-events-none" />

            <div className="w-full max-w-lg relative z-10">
                <div className="flex justify-center mb-8">
                    <StudioLogo size={44} />
                </div>

                <div className="flex items-center justify-center gap-2 mb-8">
                    {stepMeta.map((s, i) => (
                        <React.Fragment key={i}>
                            <div
                                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium border transition-all duration-300 ${i === step
                                        ? "bg-primary border-primary text-primary-foreground"
                                        : i < step
                                            ? "bg-primary/20 border-primary/30 text-primary"
                                            : "bg-muted border-border text-muted-foreground"
                                    }`}
                            >
                                {i < step ? <Check className="w-4 h-4" /> : i + 1}
                            </div>
                            {i < stepMeta.length - 1 && (
                                <div className={`w-8 h-px transition-all ${i < step ? "bg-primary/30" : "bg-border"}`} />
                            )}
                        </React.Fragment>
                    ))}
                </div>

                <div className="bg-card/80 backdrop-blur-xl rounded-2xl border border-border p-8 shadow-2xl">
                    <div className="mb-6">
                        <div className="flex items-center gap-2 mb-1">
                            {(() => {
                                const Icon = stepMeta[step].icon;
                                return <Icon className="w-4 h-4 text-accent" />;
                            })()}
                            <span className="text-xs tracking-[0.2em] uppercase text-accent/70">Step {step + 1} of {stepMeta.length}</span>
                        </div>
                        <h2 className="font-heading text-2xl font-medium text-foreground">{stepMeta[step].title}</h2>
                        <p className="text-sm text-muted-foreground mt-1">{stepMeta[step].description}</p>
                    </div>

                    {error && (
                        <div className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>
                    )}

                    {renderStep()}

                    <div className="flex items-center justify-between mt-8 pt-6 border-t border-border">
                        <Button variant="ghost" onClick={handleBack} disabled={step === 0 || saving} className="gap-1">
                            <ChevronLeft className="w-4 h-4" /> Back
                        </Button>
                        {step < stepMeta.length - 1 ? (
                            <Button onClick={handleNext} className="gap-1">
                                Continue <ChevronRight className="w-4 h-4" />
                            </Button>
                        ) : (
                            <Button onClick={handleSubmit} disabled={saving} className="gap-2">
                                {saving ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" /> Saving...
                                    </>
                                ) : (
                                    <>
                                        <Check className="w-4 h-4" /> Complete Registration
                                    </>
                                )}
                            </Button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}