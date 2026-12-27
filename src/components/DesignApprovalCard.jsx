import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import * as Dialog from "@radix-ui/react-dialog";
import { workflowService } from "@/services/workflowService";

export default function DesignApprovalCard({ id, staffView }) {
    const [design, setDesign] = useState(null);
    const [imageUrl, setImageUrl] = useState("");
    const [error, setError] = useState("");
    const [note, setNote] = useState("");
    const [busy, setBusy] = useState(false);
    const [previewOpen, setPreviewOpen] = useState(false);
    useEffect(() => workflowService.subscribeDesign(id, setDesign, () => setError("This design is unavailable for your account.")), [id]);
    useEffect(() => {
        if (!design?.storagePath) return undefined;
        let live = true, url;
        workflowService.designBlob(design.storagePath).then((blob) => { if (live) { url = URL.createObjectURL(blob); setImageUrl(url); } }).catch(() => setError("Unable to load the design image."));
        return () => { live = false; if (url) URL.revokeObjectURL(url); };
    }, [design?.storagePath]);
    const respond = async (response) => {
        setBusy(true); setError("");
        try { await workflowService.respondDesign({ designId: id, response, note }); }
        catch (reason) { setError(reason.message || "Unable to save your response."); }
        finally { setBusy(false); }
    };
    return <div className="mt-3 border border-current/20 rounded-lg p-3 space-y-3">
        <p className="font-medium">Design review {design ? `· Version ${design.version}` : ""}</p>
        {imageUrl && <button type="button" aria-label={`View design version ${design?.version}`} onClick={() => setPreviewOpen(true)} className="w-full"><img src={imageUrl} alt={`Tattoo design version ${design?.version}`} className="max-h-72 w-full object-contain rounded-md bg-background" /><span className="text-xs underline">View full design</span></button>}
        <Dialog.Root open={previewOpen} onOpenChange={setPreviewOpen}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-50 bg-black/80" /><Dialog.Content aria-describedby={undefined} className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-4xl -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-card p-4 text-foreground"><div className="flex items-center justify-between gap-3 mb-3"><Dialog.Title className="font-medium">Design version {design?.version}</Dialog.Title><Dialog.Close asChild><Button variant="outline" size="sm">Close preview</Button></Dialog.Close></div>{imageUrl && <img src={imageUrl} alt={`Full tattoo design version ${design?.version}`} className="max-h-[75dvh] w-full object-contain" />}</Dialog.Content></Dialog.Portal></Dialog.Root>
        {design && <p className="text-sm">{design.status === "pending" ? "Awaiting client approval" : design.status === "approved" ? "Client approved this version" : "Client requested changes"}</p>}
        {design?.responseNote && <p className="text-sm whitespace-pre-wrap">{design.responseNote}</p>}
        {!staffView && design?.status === "pending" && <>
            <p className="text-sm">Approve this design or request changes. Approval does not book an appointment or replace tattoo consent.</p>
            <Textarea aria-label="Design feedback" placeholder="Optional feedback for the studio" value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} />
            <div className="flex flex-wrap gap-2"><Button size="sm" disabled={busy || !imageUrl} onClick={() => respond("approved")}>Approve design</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => respond("changes_requested")}>Request changes</Button></div>
        </>}
        {error && <p role="alert" className="text-sm">{error}</p>}
    </div>;
}
