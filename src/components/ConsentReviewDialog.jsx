import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getConsentReview, listAppointmentConsents, readPrivateFile, reviewConsent } from "@/services/consentService";

const label = (key) => key.replaceAll("_", " ");

export default function ConsentReviewDialog({ appointment, onClose }) {
    const dialog = useRef(null);
    const mounted = useRef(false);
    const [records, setRecords] = useState([]);
    const [selectedId, setSelectedId] = useState("");
    const [review, setReview] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [signature, setSignature] = useState("");
    const [verified, setVerified] = useState(false);
    const [busy, setBusy] = useState(false);
    const [preview, setPreview] = useState(null);
    const consent = records.find((item) => item.id === selectedId);

    useEffect(() => {
        mounted.current = true;
        dialog.current?.showModal();
        let active = true;
        listAppointmentConsents(appointment.id).then((items) => {
            if (!active) return;
            setRecords(items);
            setSelectedId(items[0]?.id || "");
        }).catch((reason) => { if (active) setError(reason.message); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; mounted.current = false; };
    }, [appointment.id]);

    useEffect(() => {
        let active = true;
        setReview(null);
        setVerified(false);
        setSignature("");
        setPreview(null);
        setBusy(Boolean(selectedId));
        if (selectedId) getConsentReview(selectedId).then((result) => {
            if (active) setReview(result);
        }).catch((reason) => { if (active) setError(reason.message); })
            .finally(() => { if (active) setBusy(false); });
        return () => { active = false; };
    }, [selectedId]);

    useEffect(() => () => { if (preview?.url) URL.revokeObjectURL(preview.url); }, [preview]);

    const openFile = async (file, type) => {
        setError("");
        setBusy(true);
        try {
            const blob = await readPrivateFile(file.storagePath);
            if (!mounted.current) return;
            setPreview({ url: URL.createObjectURL(blob), type });
        } catch (reason) {
            setError(reason.message || "Unable to retrieve the private file.");
        } finally { setBusy(false); }
    };

    const signReview = async () => {
        setBusy(true);
        setError("");
        try {
            await reviewConsent(selectedId, signature, verified);
            setReview(await getConsentReview(selectedId));
        } catch (reason) {
            setError(reason.message || "Unable to record the review.");
        } finally { setBusy(false); }
    };

    return <dialog ref={dialog} onCancel={(event) => { event.preventDefault(); onClose(); }} aria-labelledby="consent-review-title" className="m-auto max-h-[90vh] w-[95vw] max-w-3xl overflow-y-auto rounded-xl border border-border bg-background p-6 text-foreground backdrop:bg-black/70">
        <div className="flex items-center justify-between gap-4">
            <h2 id="consent-review-title" className="font-heading text-xl">Appointment Consent Review</h2>
            <Button variant="outline" onClick={onClose}>Close</Button>
        </div>
        {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
        {loading ? <p className="mt-4">Loading consent records…</p> : !records.length ? <p className="mt-4 text-sm text-muted-foreground">No consent record has been submitted for this appointment.</p> : <div className="mt-5 space-y-4">
            <label className="block text-sm">Consent history
                <select className="mt-2 w-full rounded-md border border-input bg-background p-2" value={selectedId} disabled={busy} onChange={(event) => setSelectedId(event.target.value)}>
                    {records.map((item) => <option key={item.id} value={item.id}>{item.status} · {item.createdAt?.toDate?.().toLocaleString() || "Date unavailable"} · {item.id}</option>)}
                </select>
            </label>
            {consent && <>
                <p className="text-sm">{consent.client_name || consent.client_signature} · Form version {consent.formVersion || "legacy"} · {consent.status}</p>
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                    {["service_date", "appointment_time", "tattoo_description", "tattoo_placement", "procedure_type", "health_details", "allergies", "medications", "photography_permission", "client_signature", "signature_date"].map((key) => <div key={key}><dt className="capitalize text-muted-foreground">{label(key)}</dt><dd className="whitespace-pre-wrap">{consent[key] || "—"}</dd></div>)}
                </dl>
                <details className="rounded-lg border border-border p-3"><summary className="cursor-pointer text-sm">Health screening and acknowledgments</summary>
                    <dl className="mt-3 space-y-2 text-sm">{Object.entries({ ...consent.health_screening, ...Object.fromEntries(Object.entries(consent).filter(([, value]) => typeof value === "boolean")) }).map(([key, value]) => <div key={key}><dt className="capitalize text-muted-foreground">{label(key)}</dt><dd>{String(value)}</dd></div>)}</dl>
                </details>
                <div className="flex flex-wrap gap-2">
                    <Button variant="outline" disabled={busy || !consent.idAttachment?.storagePath} onClick={() => openFile(consent.idAttachment, "id")}>View Private ID</Button>
                    <Button variant="outline" disabled={busy || !consent.finalPdf?.storagePath} onClick={() => openFile(consent.finalPdf, "pdf")}>View Signed PDF</Button>
                </div>
                {preview && <div className="space-y-2 rounded-lg border border-border p-3">
                    <Button size="sm" variant="outline" onClick={() => setPreview(null)}>Hide private attachment</Button>
                    {preview.type === "id" ? <img src={preview.url} alt="Client government ID for staff verification" className="max-h-80 w-full object-contain" /> : <><iframe title="Signed consent PDF" src={preview.url} className="h-96 w-full" /><a className="block text-sm underline" href={preview.url} download={`consent-${consent.id}.pdf`}>Download signed PDF</a></>}
                </div>}
                {review ? <p role="status" className="rounded-lg border border-primary/30 p-3 text-sm">Reviewed by {review.artistSignature} on {review.reviewedAt?.toDate?.().toLocaleString() || "recorded date"}. Identity verified. The client’s signed record is preserved.</p> : consent.status === "signed" ? <div className="space-y-3 border-t border-border pt-4">
                    <p className="text-sm text-muted-foreground">Review the form and private ID, then record your separate staff acknowledgment.</p>
                    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={verified} onChange={(event) => setVerified(event.target.checked)} />I reviewed the consent and verified the client’s identity and age.</label>
                    <label className="block text-sm">Artist full name<Input className="mt-2" value={signature} maxLength={160} onChange={(event) => setSignature(event.target.value)} /></label>
                    <Button disabled={busy || !verified || !signature.trim()} onClick={signReview}>{busy ? "Saving…" : "Sign Staff Review"}</Button>
                </div> : <p className="text-sm text-muted-foreground">The client must sign and lock this draft before staff can record a review.</p>}
            </>}
        </div>}
    </dialog>;
}
