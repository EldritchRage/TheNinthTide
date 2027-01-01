import React, { useState, useEffect } from "react";
import { dataService as base44 } from "@/services/dataService";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { User, Share2, HeartPulse, Phone, Palette, Loader2, Save, Pencil, Sparkles } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { useAuth } from "@/lib/AuthContext";
import ImageUploader from "@/components/ImageUploader";
import { formatCalendarDate } from "@/lib/date";
import { coverageGoalOptions, flashOptions, hasTattooPersonality, labelFor, labelsFor, meaningOptions, tattooStyleOptions } from "@/lib/tattooPersonality";

const shirtSizes = ["XS", "S", "M", "L", "XL", "2XL", "3XL"];

function Section({ icon: Icon, title, children }) {
    return (
        <div className="bg-card border border-border rounded-xl p-6">
            <div className="flex items-center gap-2 mb-5">
                <Icon className="w-4 h-4 text-accent" />
                <h3 className="font-heading text-lg">{title}</h3>
            </div>
            {children}
        </div>
    );
}

function DisplayField({ label, value }) {
    return (
        <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground mb-1">{label}</p>
            <p className="text-sm text-foreground">{value || <span className="text-muted-foreground/40">Not provided</span>}</p>
        </div>
    );
}

function EditField({ label, value, onChange, type = "text", textarea = false }) {
    return (
        <div className="space-y-1.5">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">{label}</Label>
            {textarea ? (
                <Textarea value={value || ""} onChange={(e) => onChange(e.target.value)} className="min-h-[60px]" />
            ) : (
                <Input type={type} value={value || ""} onChange={(e) => onChange(e.target.value)} className="h-10" />
            )}
        </div>
    );
}

function Chip({ selected, onClick, children }) {
    return (
        <button
            type="button"
            aria-pressed={selected}
            onClick={onClick}
            className={`px-4 py-2 rounded-lg border text-sm font-medium transition-all ${selected ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:border-muted-foreground/30"}`}
        >
            {children}
        </button>
    );
}

function ChipField({ label, options, isSelected, onToggle }) {
    return (
        <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground mb-2">{label}</p>
            <div className="flex flex-wrap gap-2">
                {options.map((option) => (
                    <Chip key={option.value} selected={isSelected(option.value)} onClick={() => onToggle(option.value)}>
                        {option.label}
                    </Chip>
                ))}
            </div>
        </div>
    );
}

export default function Profile() {
    const { user } = useAuth();
    const [loading, setLoading] = useState(true);
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [profile, setProfile] = useState(null);
    const [formData, setFormData] = useState({});

    useEffect(() => {
        const fetchProfile = async () => {
            try {
                const profiles = await base44.entities.ClientProfile.filter({ ownerId: user.uid });
                if (profiles?.[0]) {
                    setProfile(profiles[0]);
                    setFormData(profiles[0]);
                }
            } catch (err) {
                // silent
            } finally {
                setLoading(false);
            }
        };
        fetchProfile();
    }, [user.uid]);

    const update = (field, value) => setFormData((prev) => ({ ...prev, [field]: value }));

    const toggleListValue = (field, value) => {
        const current = Array.isArray(formData[field]) ? formData[field] : [];
        update(field, current.includes(value) ? current.filter((item) => item !== value) : [...current, value]);
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            await base44.entities.ClientProfile.update(profile.id, formData);
            setProfile(formData);
            setEditing(false);
        } catch (err) {
            // silent
        } finally {
            setSaving(false);
        }
    };

    const handleCancel = () => {
        setFormData(profile);
        setEditing(false);
    };

    const handleProfilePhoto = async (url) => {
        await base44.entities.ClientProfile.update(profile.id, { profile_photo_url: url });
        setProfile((current) => ({ ...current, profile_photo_url: url }));
        setFormData((current) => ({ ...current, profile_photo_url: url }));
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-full min-h-[400px]">
                <div className="w-8 h-8 border-2 border-accent/20 border-t-accent rounded-full animate-spin" />
            </div>
        );
    }

    if (!profile) {
        return (
            <div className="p-6 md:p-10 max-w-4xl mx-auto">
                <PageHeader title="Profile" />
                <p className="text-muted-foreground">Please complete your onboarding first.</p>
            </div>
        );
    }

    const d = editing ? formData : profile;

    return (
        <div className="p-6 md:p-10 max-w-4xl mx-auto">
            <PageHeader
                accent="Account"
                title="My Profile"
                subtitle="Your personal information, kept secure and editable at any time."
            >
                {!editing ? (
                    <Button onClick={() => setEditing(true)} variant="outline" className="gap-2">
                        <Pencil className="w-4 h-4" /> Edit Profile
                    </Button>
                ) : (
                    <div className="flex gap-2">
                        <Button onClick={handleCancel} variant="ghost">Cancel</Button>
                        <Button onClick={handleSave} disabled={saving} className="gap-2">
                            {saving ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" /> Saving...
                                </>
                            ) : (
                                <>
                                    <Save className="w-4 h-4" /> Save Changes
                                </>
                            )}
                        </Button>
                    </div>
                )}
            </PageHeader>

            <div className="space-y-5">
                <div className="bg-card border border-border rounded-xl p-6 flex flex-col sm:flex-row items-center gap-5">
                    <div className="w-24 h-24 rounded-full overflow-hidden bg-muted border border-border flex items-center justify-center shrink-0">
                        {d.profile_photo_url ? (
                            <img src={d.profile_photo_url} alt={`${d.first_name || "Client"} profile`} className="w-full h-full object-cover" />
                        ) : (
                            <User className="w-10 h-10 text-muted-foreground" />
                        )}
                    </div>
                    <div className="text-center sm:text-left">
                        <h3 className="font-heading text-lg">Profile Picture</h3>
                        <p className="text-sm text-muted-foreground mt-1 mb-3">JPG, PNG, or WebP. Your client profile icon is used when no photo is uploaded.</p>
                        {editing && (
                            <ImageUploader onUpload={handleProfilePhoto} category="profile" label={d.profile_photo_url ? "Change Picture" : "Upload Picture"} />
                        )}
                    </div>
                </div>
                <Section icon={User} title="Personal Information">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {editing ? (
                            <>
                                <EditField label="First Name" value={d.first_name} onChange={(v) => update("first_name", v)} />
                                <EditField label="Last Name" value={d.last_name} onChange={(v) => update("last_name", v)} />
                                <EditField label="Birthday" value={d.birthday} onChange={(v) => update("birthday", v)} type="date" />
                                <EditField label="Phone Number" value={d.phone_number} onChange={(v) => update("phone_number", v)} type="tel" />
                                <div className="md:col-span-2">
                                    <EditField label="Email Address" value={d.email} onChange={(v) => update("email", v)} type="email" />
                                </div>
                                <div className="md:col-span-2">
                                    <EditField label="Home Address" value={d.home_address} onChange={(v) => update("home_address", v)} textarea />
                                </div>
                            </>
                        ) : (
                            <>
                                <DisplayField label="First Name" value={d.first_name} />
                                <DisplayField label="Last Name" value={d.last_name} />
                                <DisplayField label="Birthday" value={formatCalendarDate(d.birthday, { month: "long", day: "numeric", year: "numeric" })} />
                                <DisplayField label="Phone Number" value={d.phone_number} />
                                <DisplayField label="Email Address" value={d.email} />
                                <div className="md:col-span-2">
                                    <DisplayField label="Home Address" value={d.home_address} />
                                </div>
                            </>
                        )}
                    </div>
                </Section>

                <Section icon={Share2} title="Social Media">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {editing ? (
                            <>
                                <EditField label="Instagram" value={d.instagram} onChange={(v) => update("instagram", v)} />
                                <EditField label="Facebook" value={d.facebook} onChange={(v) => update("facebook", v)} />
                                <EditField label="TikTok" value={d.tiktok} onChange={(v) => update("tiktok", v)} />
                            </>
                        ) : (
                            <>
                                <DisplayField label="Instagram" value={d.instagram} />
                                <DisplayField label="Facebook" value={d.facebook} />
                                <DisplayField label="TikTok" value={d.tiktok} />
                            </>
                        )}
                    </div>
                </Section>

                <Section icon={HeartPulse} title="Medical Information">
                    <div className="space-y-4">
                        {editing ? (
                            <>
                                <EditField label="Allergies" value={d.allergies} onChange={(v) => update("allergies", v)} textarea />
                                <EditField label="Skin Conditions" value={d.skin_conditions} onChange={(v) => update("skin_conditions", v)} textarea />
                                <EditField label="Blood Conditions" value={d.blood_conditions} onChange={(v) => update("blood_conditions", v)} />
                                <EditField label="Current Medications" value={d.current_medications} onChange={(v) => update("current_medications", v)} textarea />
                            </>
                        ) : (
                            <>
                                <DisplayField label="Allergies" value={d.allergies} />
                                <DisplayField label="Skin Conditions" value={d.skin_conditions} />
                                <DisplayField label="Blood Conditions" value={d.blood_conditions} />
                                <DisplayField label="Current Medications" value={d.current_medications} />
                            </>
                        )}
                    </div>
                </Section>

                <Section icon={Phone} title="Emergency Contact">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {editing ? (
                            <>
                                <EditField label="Emergency Contact Name" value={d.emergency_contact_name} onChange={(v) => update("emergency_contact_name", v)} />
                                <EditField label="Emergency Contact Phone" value={d.emergency_contact_phone} onChange={(v) => update("emergency_contact_phone", v)} type="tel" />
                            </>
                        ) : (
                            <>
                                <DisplayField label="Emergency Contact Name" value={d.emergency_contact_name} />
                                <DisplayField label="Emergency Contact Phone" value={d.emergency_contact_phone} />
                            </>
                        )}
                    </div>
                </Section>

                <Section icon={Palette} title="Tattoo Preferences & Merch">
                    <div className="space-y-5">
                        <div>
                            <p className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Preferred Aftercare</p>
                            {editing ? (
                                <div className="grid grid-cols-2 gap-3">
                                    {[
                                        { value: "second_skin", label: "Second Skin", desc: "Protective film barrier" },
                                        { value: "ointment", label: "Ointment", desc: "Traditional healing balm" },
                                    ].map((opt) => (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            onClick={() => update("preferred_aftercare", opt.value)}
                                            className={`p-4 rounded-lg border text-left transition-all ${d.preferred_aftercare === opt.value ? "border-primary bg-primary/5" : "border-border hover:border-muted-foreground/30"}`}
                                        >
                                            <div className="font-heading text-base">{opt.label}</div>
                                            <p className="text-xs text-muted-foreground mt-0.5">{opt.desc}</p>
                                        </button>
                                    ))}
                                </div>
                            ) : (
                                <span className="px-3 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-medium">
                                    {d.preferred_aftercare === "second_skin" ? "Second Skin" : "Ointment"}
                                </span>
                            )}
                        </div>
                        <div>
                            <p className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Shirt Size</p>
                            {editing ? (
                                <div className="flex flex-wrap gap-2">
                                    {shirtSizes.map((size) => (
                                        <button
                                            key={size}
                                            type="button"
                                            onClick={() => update("shirt_size", size)}
                                            className={`px-4 py-2 rounded-lg border text-sm font-medium transition-all ${d.shirt_size === size ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:border-muted-foreground/30"}`}
                                        >
                                            {size}
                                        </button>
                                    ))}
                                </div>
                            ) : (
                                <span className="px-3 py-1.5 rounded-full bg-accent/10 text-accent text-sm font-medium">
                                    {d.shirt_size || "Not set"}
                                </span>
                            )}
                        </div>
                    </div>
                </Section>

                <Section icon={Sparkles} title="Tattoo Personality">
                    <p className="text-sm text-muted-foreground mb-5">
                        Optional. Tell the studio what you love so pieces can be planned around your style.
                        Only you and Drowned God Studio can see this.
                    </p>
                    {editing ? (
                        <div className="space-y-5">
                            <ChipField
                                label="Preferred Styles (pick any)"
                                options={tattooStyleOptions}
                                isSelected={(value) => Array.isArray(d.tattoo_styles) && d.tattoo_styles.includes(value)}
                                onToggle={(value) => toggleListValue("tattoo_styles", value)}
                            />
                            <EditField label="Other Styles You Love" value={d.tattoo_styles_other} onChange={(v) => update("tattoo_styles_other", v)} />
                            <ChipField
                                label="Coverage Goals (pick any)"
                                options={coverageGoalOptions}
                                isSelected={(value) => Array.isArray(d.coverage_goals) && d.coverage_goals.includes(value)}
                                onToggle={(value) => toggleListValue("coverage_goals", value)}
                            />
                            <ChipField
                                label="Open to Random Flash?"
                                options={flashOptions}
                                isSelected={(value) => d.open_to_flash === value}
                                onToggle={(value) => update("open_to_flash", d.open_to_flash === value ? "" : value)}
                            />
                            <ChipField
                                label="Does a Tattoo Need Meaning?"
                                options={meaningOptions}
                                isSelected={(value) => d.tattoo_meaning === value}
                                onToggle={(value) => update("tattoo_meaning", d.tattoo_meaning === value ? "" : value)}
                            />
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <EditField label="Favorite Placements" value={d.favorite_placements} onChange={(v) => update("favorite_placements", v)} />
                                <EditField label="Placements to Avoid" value={d.avoid_placements} onChange={(v) => update("avoid_placements", v)} />
                            </div>
                        </div>
                    ) : hasTattooPersonality(d) ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <DisplayField label="Preferred Styles" value={[...labelsFor(tattooStyleOptions, d.tattoo_styles), d.tattoo_styles_other].filter(Boolean).join(", ")} />
                            <DisplayField label="Coverage Goals" value={labelsFor(coverageGoalOptions, d.coverage_goals).join(", ")} />
                            <DisplayField label="Open to Random Flash" value={labelFor(flashOptions, d.open_to_flash)} />
                            <DisplayField label="Meaning" value={labelFor(meaningOptions, d.tattoo_meaning)} />
                            <DisplayField label="Favorite Placements" value={d.favorite_placements} />
                            <DisplayField label="Placements to Avoid" value={d.avoid_placements} />
                        </div>
                    ) : (
                        <p className="text-sm text-muted-foreground">
                            Not filled out yet. Tap Edit Profile to add your styles, coverage goals, and flash preferences.
                        </p>
                    )}
                </Section>
            </div>
        </div>
    );
}
