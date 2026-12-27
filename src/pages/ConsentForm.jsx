import React, { useEffect, useMemo, useRef, useState } from "react";
import { dataService as base44 } from "@/services/dataService";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Check, FileWarning, ImageUp, Loader2, LockKeyhole, PenLine, Printer, ShieldCheck } from "lucide-react";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { useAuth } from "@/lib/AuthContext";
import {
    createConsentDraft,
    finalizeConsent,
    readPrivateFile,
    updateConsentDraft,
    uploadConsentPdf,
    uploadGovernmentId,
} from "@/services/consentService";

const healthQuestions = [
    ["diabetes", "Diabetes or delayed wound healing"],
    ["allergies", "Allergies or prior reaction to ink, latex, adhesive, soap, or ointment"],
    ["cold_sores", "Cold sores or fever blisters"],
    ["epilepsy", "Epilepsy or seizure disorder"],
    ["heart_condition", "Heart condition or implanted cardiac device"],
    ["bleeding_disorder", "Hemophilia, bleeding disorder, or unusual bleeding"],
    ["hepatitis", "Hepatitis"],
    ["hiv_aids", "HIV or AIDS"],
    ["blood_thinners", "Blood-thinning medication or medicine affecting clotting"],
    ["site_condition", "Moles, freckles, rash, sunburn, cuts, or irritation at the tattoo site"],
    ["pregnancy", "Pregnant, possibly pregnant, or breastfeeding"],
    ["immune_or_illness", "Immune suppression, current infection, fever, or recent illness"],
    ["skin_medication", "Isotretinoin or another medicine affecting skin healing"],
    ["keloids", "History of keloids or raised scars"],
];

const risks = [
    "Tattooing punctures the skin and may cause pain, bleeding, swelling, tenderness, bruising, itching, scabbing, pigment migration, or temporary skin irritation.",
    "Possible complications include infection, allergic or inflammatory reaction, scarring or keloids, uneven pigment, fading, color change, and the need for touch-up work.",
    "Medical conditions, medication, sun exposure, aftercare, and individual healing can affect the result. No exact color, healing time, or final appearance is guaranteed.",
    "Tattoo ink is permanent. Removal may be expensive, painful, incomplete, and may cause scarring or color changes.",
    "The artist may stop or postpone the procedure if continuing appears unsafe, consent is impaired, or the requested placement or design is unsuitable.",
];

const acknowledgments = [
    ["not_impaired", "I am not under the influence of alcohol, cannabis, illegal drugs, or any substance that impairs my ability to consent."],
    ["medical_complete", "I have disclosed relevant health conditions, medications, allergies, and skin conditions truthfully and completely."],
    ["questions_answered", "I have had the opportunity to ask questions. The procedure, placement, design, risks, and expected aftercare have been explained in language I understand."],
    ["photo_records", "I understand photographs may be needed for treatment records. Promotional use requires my separate choice below."],
    ["procedure_authorized", "I authorize the licensed artist to perform the tattoo described below and understand I may withdraw consent before or during the procedure, subject to agreed payment policies."],
    ["aftercare_agreed", "I agree to follow written and verbal aftercare instructions and seek medical care for concerning symptoms."],
];

const blankForm = {
    form_version: 2,
    id_type: "",
    emergency_contact: "",
    service_date: "",
    appointment_time: "",
    health_screening: {},
    health_details: "",
    healthcare_professional: "",
    risks_acknowledged: false,
    not_impaired: false,
    medical_complete: false,
    questions_answered: false,
    photo_records: false,
    procedure_authorized: false,
    aftercare_agreed: false,
    photography_permission: "",
    tattoo_description: "",
    tattoo_placement: "",
    procedure_type: "new",
    procedure_duration: "",
    client_signature: "",
    signature_date: new Date().toISOString().split("T")[0],
    artist_signature: "",
};

function Section({ number, title, children }) {
    return (
        <section className="overflow-hidden rounded-xl border border-border bg-card">
            <header className="flex items-center gap-3 border-b border-accent/25 bg-foreground/[0.035] px-5 py-4">
                <span className="flex h-7 w-7 items-center justify-center rounded-full border border-accent/40 text-xs font-semibold text-accent">{number}</span>
                <h2 className="font-heading text-xl">{title}</h2>
            </header>
            <div className="p-5 md:p-6">{children}</div>
        </section>
    );
}

function Field({ label, ...props }) {
    return <div className="space-y-2"><Label className="text-xs uppercase tracking-wider text-muted-foreground">{label}</Label><Input {...props} /></div>;
}

export default function ConsentForm() {
    const { user } = useAuth();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [printing, setPrinting] = useState(false);
    const [profile, setProfile] = useState(null);
    const [appointments, setAppointments] = useState([]);
    const [consents, setConsents] = useState([]);
    const [appointmentId, setAppointmentId] = useState("");
    const [existingId, setExistingId] = useState(null);
    const [saved, setSaved] = useState(false);
    const [status, setStatus] = useState("draft");
    const [idAttachment, setIdAttachment] = useState(null);
    const [idPreviewUrl, setIdPreviewUrl] = useState("");
    const [error, setError] = useState("");
    const [form, setForm] = useState(blankForm);
    const printRef = useRef(null);

    useEffect(() => {
        Promise.all([
            base44.entities.ClientProfile.filter({ ownerId: user.uid }),
            base44.entities.ConsentForm.filter({ ownerId: user.uid }),
            base44.entities.Appointment.filter({ ownerId: user.uid, status: "approved" }, "date", 50),
        ]).then(([profiles, forms, approvedAppointments]) => {
            setProfile(profiles?.[0] || null);
            setConsents(forms || []);
            setAppointments(approvedAppointments || []);
            if (approvedAppointments?.[0]) selectAppointment(approvedAppointments[0].id, forms || [], approvedAppointments);
        }).finally(() => setLoading(false));
    }, [user.uid]);

    useEffect(() => () => { if (idPreviewUrl?.startsWith("blob:")) URL.revokeObjectURL(idPreviewUrl); }, [idPreviewUrl]);

    const selectAppointment = (nextId, knownConsents = consents, knownAppointments = appointments) => {
        const appointment = knownAppointments.find((item) => item.id === nextId);
        const record = knownConsents
            .filter((item) => item.appointmentId === nextId)
            .sort((a, b) => (a.status === "signed" ? -1 : b.status === "signed" ? 1 : 0))[0];
        setAppointmentId(nextId);
        setExistingId(record?.id || null);
        setStatus(record?.status || "draft");
        setIdAttachment(record?.idAttachment || null);
        setIdPreviewUrl("");
        setForm({
            ...blankForm,
            service_date: appointment?.date || "",
            appointment_time: appointment?.time || "",
            ...(record || {}),
            health_screening: record?.health_screening || {},
        });
        setSaved(Boolean(record));
        if (record?.idAttachment?.storagePath) {
            readPrivateFile(record.idAttachment.storagePath)
                .then((blob) => setIdPreviewUrl(URL.createObjectURL(blob)))
                .catch(() => setError("The saved ID image could not be loaded."));
        }
    };

    const locked = status === "signed";
    const update = (key, value) => { if (locked) return; setForm((current) => ({ ...current, [key]: value })); setSaved(false); };
    const updateHealth = (key, value) => update("health_screening", { ...form.health_screening, [key]: value });
    const clientName = useMemo(() => [profile?.first_name, profile?.last_name].filter(Boolean).join(" "), [profile]);
    const healthComplete = healthQuestions.every(([key]) => ["yes", "no"].includes(form.health_screening?.[key]));
    const acknowledgmentsComplete = acknowledgments.every(([key]) => form[key]);
    const canSign = healthComplete && form.risks_acknowledged && acknowledgmentsComplete && form.client_signature.trim() && form.signature_date && idAttachment && appointmentId;

    const payload = () => ({
        ...form,
        form_version: 3,
        formVersion: 3,
        client_name: clientName || form.client_signature,
        client_email: profile?.email || user.email || "",
        client_phone: profile?.phone_number || "",
        client_birthday: profile?.birthday || "",
        client_address: profile?.home_address || "",
        allergies: profile?.allergies || "",
        medications: profile?.current_medications || "",
        acknowledged_risks: form.risks_acknowledged,
        acknowledged_infection: form.risks_acknowledged,
        acknowledged_allergic: form.risks_acknowledged,
        acknowledged_healing: form.risks_acknowledged,
        medical_disclosure: form.health_details,
        photography_consent: form.photography_permission === "yes",
        age_verified: true,
        liability_acknowledged: form.procedure_authorized,
    });

    const handleSave = async () => {
        if (locked) return existingId;
        setSaving(true);
        setError("");
        try {
            let id = existingId;
            if (id) await updateConsentDraft(id, payload());
            else id = await createConsentDraft(appointmentId, payload());
            setExistingId(id);
            setSaved(true);
            return id;
        } catch (saveError) {
            setError(saveError.message || "Unable to save this consent draft.");
            throw saveError;
        } finally { setSaving(false); }
    };

    const handleIdUpload = async (event) => {
        const file = event.target.files?.[0];
        if (!file || locked) return;
        setSaving(true);
        setError("");
        try {
            const consentId = existingId || await createConsentDraft(appointmentId, payload());
            setExistingId(consentId);
            const attachment = await uploadGovernmentId(consentId, file);
            setIdAttachment(attachment);
            setIdPreviewUrl(URL.createObjectURL(file));
            setSaved(true);
        } catch (uploadError) {
            setError(uploadError.message || "Unable to upload the ID image.");
        } finally {
            setSaving(false);
            event.target.value = "";
        }
    };

    const createPdfBlob = async () => {
        if (!printRef.current) throw new Error("The consent document is unavailable.");
        const image = printRef.current.querySelector("img");
        if (image && !image.complete) await image.decode();
        const canvas = await html2canvas(printRef.current, { scale: 2, backgroundColor: "#fff", useCORS: true });
        const pdf = new jsPDF("p", "mm", "letter");
        const width = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
        const imageHeight = canvas.height * width / canvas.width;
        let remaining = imageHeight;
        let y = 0;
        pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, y, width, imageHeight);
        remaining -= pageHeight;
        while (remaining > 0) { y = remaining - imageHeight; pdf.addPage(); pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, y, width, imageHeight); remaining -= pageHeight; }
        return pdf.output("blob");
    };

    const downloadBlob = (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "Drowned-God-Studio-Consent-Form.pdf";
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const handleFinalize = async () => {
        if (!canSign || locked) return;
        setPrinting(true);
        setError("");
        try {
            const consentId = await handleSave();
            const pdfBlob = await createPdfBlob();
            const finalPdf = await uploadConsentPdf(consentId, pdfBlob);
            await finalizeConsent(consentId);
            setForm((current) => ({ ...current, finalPdf }));
            setStatus("signed");
            setSaved(true);
            downloadBlob(pdfBlob);
        } catch (finalizeError) {
            setError(finalizeError.message || "Unable to finalize the consent. Your draft remains saved.");
        } finally { setPrinting(false); }
    };

    const handlePrint = async () => {
        setPrinting(true);
        setError("");
        try {
            const blob = locked && form.finalPdf?.storagePath ? await readPrivateFile(form.finalPdf.storagePath) : await createPdfBlob();
            downloadBlob(blob);
        } catch (printError) {
            setError(printError.message || "Unable to download the signed copy.");
        } finally { setPrinting(false); }
    };

    if (loading) return <div className="flex min-h-[400px] items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-accent" /></div>;

    return (
        <div className="mx-auto max-w-5xl p-6 md:p-10">
            <div className="mb-8">
                <div className="mb-2 flex items-center gap-2"><div className="h-px w-8 bg-accent/50"/><span className="text-xs uppercase tracking-[.25em] text-accent/70">Client record</span></div>
                <h1 className="font-heading text-3xl font-medium tracking-tight md:text-4xl">Drowned God Studio Consent Form</h1>
                <p className="mt-2 text-sm text-muted-foreground md:text-base">Review every section carefully. Your electronic signature creates your studio consent record.</p>
            </div>

            <div className="mb-6 flex items-start gap-3 rounded-xl border border-accent/25 bg-accent/5 p-4">
                <FileWarning className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                <p className="text-sm leading-relaxed">This digital form is for clients age 18 or older. Drowned God Studio does not use this form as minor consent. Contact the studio before booking if age verification is in question.</p>
            </div>
            {locked && <div className="mb-6 flex items-center gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4"><LockKeyhole className="h-5 w-5 text-primary"/><p className="text-sm">This signed consent is locked. Corrections require a new consent record rather than changing what was signed.</p></div>}
            {!locked && saved && <div className="mb-6 flex items-center gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4"><ShieldCheck className="h-5 w-5 text-primary"/><p className="text-sm">Your draft is saved. It remains editable until you choose “Sign &amp; Lock Consent.”</p></div>}
            {error && <div className="mb-6 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}

            <div className="mb-6 space-y-2 rounded-xl border border-border bg-card p-5">
                <Label htmlFor="consent-appointment" className="text-xs uppercase tracking-wider text-muted-foreground">Confirmed appointment / procedure</Label>
                <select id="consent-appointment" value={appointmentId} onChange={(event) => selectAppointment(event.target.value)} className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm" disabled={locked}>
                    <option value="">Choose a confirmed appointment</option>
                    {appointments.map((appointment) => <option key={appointment.id} value={appointment.id}>{appointment.date} at {appointment.time}{appointment.description ? ` — ${appointment.description}` : ""}</option>)}
                </select>
                {appointments.length === 0 && <p className="text-xs text-muted-foreground">A confirmed appointment is required before a consent record can be created.</p>}
            </div>

            <div className={`space-y-6 ${locked ? "pointer-events-none opacity-80" : ""}`}>
                <Section number="1" title="Client and service information">
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                        <Field label="Client full legal name" value={clientName} readOnly />
                        <Field label="Date of birth" value={profile?.birthday || ""} readOnly />
                        <Field label="Type of photo ID" value={form.id_type} onChange={(e) => update("id_type", e.target.value)} placeholder="Driver's license, state ID..." />
                        <Field label="Address" value={profile?.home_address || ""} readOnly />
                        <Field label="Phone" value={profile?.phone_number || ""} readOnly />
                        <Field label="Emergency contact / phone" value={form.emergency_contact} onChange={(e) => update("emergency_contact", e.target.value)} />
                        <Field label="Date of service" type="date" value={form.service_date} onChange={(e) => update("service_date", e.target.value)} />
                        <Field label="Appointment time" type="time" value={form.appointment_time} onChange={(e) => update("appointment_time", e.target.value)} />
                    </div>
                    <p className="mt-4 text-xs text-muted-foreground">Update locked contact details from your Profile page.</p>
                </Section>

                <Section number="2" title="Health and skin screening">
                    <p className="mb-4 text-sm leading-relaxed text-muted-foreground">A “Yes” does not automatically prevent tattooing. It helps your artist decide whether the procedure should be modified, postponed, or discussed with a healthcare professional.</p>
                    <div className="divide-y divide-border rounded-lg border border-border">
                        {healthQuestions.map(([key, label]) => <div key={key} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"><span className="text-sm">{label}</span><div className="flex shrink-0 gap-2">{["yes", "no"].map((answer) => <button key={answer} type="button" onClick={() => updateHealth(key, answer)} className={`rounded-md border px-4 py-1.5 text-xs font-medium uppercase tracking-wider transition ${form.health_screening?.[key] === answer ? "border-accent bg-accent/15 text-accent" : "border-border text-muted-foreground hover:border-accent/40"}`}>{answer}</button>)}</div></div>)}
                    </div>
                    <div className="mt-4 space-y-2"><Label>Explain any “Yes” answer, medication, allergy, or relevant condition</Label><Textarea value={form.health_details} onChange={(e) => update("health_details", e.target.value)} rows={4} /></div>
                    <div className="mt-4"><Field label="Healthcare professional / phone (if applicable)" value={form.healthcare_professional} onChange={(e) => update("healthcare_professional", e.target.value)} /></div>
                </Section>

                <Section number="3" title="Preservice information and risks">
                    <div className="space-y-3">{risks.map((risk) => <p key={risk} className="flex gap-3 text-sm leading-relaxed"><span className="mt-1 text-accent">◆</span><span>{risk}</span></p>)}</div>
                    <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-muted/20 p-4"><Checkbox checked={form.risks_acknowledged} onCheckedChange={(value) => update("risks_acknowledged", Boolean(value))}/><span className="text-sm font-medium">I have read and understand the preservice information and risks above.</span></label>
                </Section>

                <Section number="4" title="Client acknowledgments and consent">
                    <div className="space-y-3">{acknowledgments.map(([key, text]) => <label key={key} className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-4 hover:border-accent/30"><Checkbox checked={form[key]} onCheckedChange={(value) => update(key, Boolean(value))}/><span className="text-sm leading-relaxed">{text}</span></label>)}</div>
                    <div className="mt-5 rounded-lg border border-accent/20 bg-accent/5 p-4"><p className="mb-3 text-sm font-medium">Optional promotional photo permission</p><div className="flex flex-col gap-2 sm:flex-row">{[["yes", "Yes, studio portfolio, website, app, and social media"], ["no", "No promotional use"]].map(([value, label]) => <button key={value} type="button" onClick={() => update("photography_permission", value)} className={`rounded-lg border px-4 py-3 text-left text-sm ${form.photography_permission === value ? "border-accent bg-accent/15" : "border-border bg-card"}`}>{label}</button>)}</div></div>
                </Section>

                <Section number="5" title="Tattoo and procedure record">
                    <div className="grid gap-4 md:grid-cols-2">
                        <Field label="Tattoo description / design" value={form.tattoo_description} onChange={(e) => update("tattoo_description", e.target.value)} />
                        <Field label="Placement" value={form.tattoo_placement} onChange={(e) => update("tattoo_placement", e.target.value)} />
                        <div className="space-y-2"><Label className="text-xs uppercase tracking-wider text-muted-foreground">Procedure type</Label><div className="flex gap-2">{["new", "touch-up", "cover-up"].map((type) => <button key={type} type="button" onClick={() => update("procedure_type", type)} className={`rounded-md border px-3 py-2 text-xs capitalize ${form.procedure_type === type ? "border-accent bg-accent/15" : "border-border"}`}>{type}</button>)}</div></div>
                        <Field label="Procedure duration (artist may complete)" value={form.procedure_duration} onChange={(e) => update("procedure_duration", e.target.value)} />
                    </div>
                    <div className="mt-6 border-t border-border pt-5"><h3 className="mb-4 flex items-center gap-2 font-heading text-lg"><PenLine className="h-4 w-4 text-accent"/> Electronic signatures</h3><div className="grid gap-4 md:grid-cols-2"><Field label="Client signature - type full legal name" value={form.client_signature} onChange={(e) => update("client_signature", e.target.value)} placeholder={clientName || "Full legal name"}/><Field label="Signature date" type="date" value={form.signature_date} onChange={(e) => update("signature_date", e.target.value)}/><Field label="Artist signature - studio use" value={form.artist_signature} readOnly placeholder="Completed by studio staff"/></div></div>
                </Section>

                <Section number="6" title="Government-issued ID">
                    <div className="grid items-start gap-5 md:grid-cols-[1fr_280px]">
                        <div>
                            <p className="text-sm leading-relaxed text-muted-foreground">Upload a clear image of the ID used for age and identity verification. It is stored privately with this appointment’s consent record, not in your tattoo gallery.</p>
                            {!locked && !idAttachment && <label className="mt-4 inline-flex h-11 cursor-pointer items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"><ImageUp className="mr-2 h-4 w-4"/>Upload ID image<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={handleIdUpload}/></label>}
                            <p className="mt-2 text-xs text-muted-foreground">JPG, PNG, or WebP; maximum 8 MB. Replacement is disabled after upload. Contact the studio if the wrong image was selected.</p>
                        </div>
                        <div className="flex min-h-40 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/20">{idPreviewUrl ? <img src={idPreviewUrl} alt="Government-issued ID attached to this consent" className="max-h-56 w-full object-contain"/> : <span className="px-4 text-center text-xs text-muted-foreground">No ID image attached</span>}</div>
                    </div>
                </Section>
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                {!locked && <Button variant="outline" onClick={handleSave} disabled={!appointmentId || saving} className="h-12 flex-1">{saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin"/>Saving...</> : saved ? <><Check className="mr-2 h-4 w-4"/>Draft saved</> : "Save Draft"}</Button>}
                {!locked && <Button onClick={handleFinalize} disabled={!canSign || saving || printing} className="h-12 flex-1"><LockKeyhole className="mr-2 h-4 w-4"/>{printing ? "Securing consent..." : "Sign & Lock Consent"}</Button>}
                <Button variant="outline" onClick={handlePrint} disabled={!existingId || printing} className="h-12 flex-1"><Printer className="mr-2 h-4 w-4"/>{printing ? "Generating PDF..." : locked ? "Download Signed Copy" : "Preview PDF"}</Button>
            </div>
            {!locked && !canSign && <p className="mt-3 text-center text-xs text-muted-foreground">Choose a confirmed appointment, attach an ID, answer every health question, accept the required acknowledgments, and sign before locking the record.</p>}

            <div ref={printRef} style={{ position: "fixed", left: "-10000px", top: 0, width: 816, background: "white", color: "#181b1d", padding: 48, fontFamily: "Arial, sans-serif", fontSize: 12 }}>
                <h1 style={{ textAlign: "center", fontSize: 25, marginBottom: 4 }}>Drowned God Studio Consent Form</h1><p style={{ textAlign: "center", color: "#596166", marginBottom: 22 }}>Digital client record and informed consent<br/>Appointment record: {appointmentId || "—"}</p>
                {["Client and service information", "Health and skin screening", "Preservice information and risks", "Client acknowledgments and consent", "Tattoo and procedure record"].map((title, i) => <React.Fragment key={title}><h2 style={{ background: "#181b1d", color: "white", padding: 9, borderBottom: "2px solid #b89447", marginTop: 16 }}>{i + 1}. {title}</h2>{i === 0 && <p>Name: {clientName}<br/>DOB: {profile?.birthday || "—"} &nbsp; ID: {form.id_type || "—"}<br/>Address: {profile?.home_address || "—"}<br/>Phone: {profile?.phone_number || "—"} &nbsp; Emergency contact: {form.emergency_contact || "—"}<br/>Service: {form.service_date || "—"} {form.appointment_time || ""}</p>}{i === 1 && <>{healthQuestions.map(([key, label]) => <div key={key} style={{ padding: "4px 0", borderBottom: "1px solid #ddd" }}>{label}: <b>{(form.health_screening[key] || "—").toUpperCase()}</b></div>)}<p>Details: {form.health_details || "None disclosed"}</p></>}{i === 2 && risks.map((text) => <p key={text}>[X] {text}</p>)}{i === 3 && <>{acknowledgments.map(([, text]) => <p key={text}>[X] {text}</p>)}<p>Promotional photos: {form.photography_permission || "No selection"}</p></>}{i === 4 && <p>Description: {form.tattoo_description || "—"}<br/>Placement: {form.tattoo_placement || "—"}<br/>Type: {form.procedure_type}<br/><br/>Client signature: <b>{form.client_signature}</b> &nbsp; Date: {form.signature_date}<br/><br/>Artist signature: {form.artist_signature || "________________________"}</p>}</React.Fragment>)}
                <h2 style={{ background: "#181b1d", color: "white", padding: 9, borderBottom: "2px solid #b89447", marginTop: 16 }}>6. Government-issued ID</h2>
                {idPreviewUrl ? <img src={idPreviewUrl} alt="Government-issued ID" style={{ display: "block", maxWidth: "100%", maxHeight: 390, objectFit: "contain", margin: "12px auto" }}/> : <p>No ID image attached.</p>}
            </div>
        </div>
    );
}
