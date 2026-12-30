import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Calendar, ClipboardList, Package, Plus, Save, Send } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { workflowService as service, nativeStudioTools, StudioTools } from "@/services/workflowService";
import { loadClientDirectory } from "@/services/messagingService";

const stageNames = { inquiry: "New inquiry", needs_quote: "Needs quote", needs_design: "Needs design", awaiting_approval: "Awaiting client approval", ready_to_schedule: "Ready to schedule", scheduled: "Scheduled", closed: "Closed" };
const sources = { app: "In-app message", sms: "Text message", snapchat: "Snapchat", instagram: "Instagram", gmail: "Gmail", yahoo: "Yahoo", other: "Other" };
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const blank = () => ({ clientName: "", clientId: "", contact: "", source: "app", summary: "", stage: "inquiry", quoteDollars: "", specialConditions: "", conditionsReviewed: false });
const selectStyle = "w-full min-h-10 border border-input rounded-md bg-background px-3 text-sm";
const money = (cents) => new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" }).format(cents / 100);
function Field({ label, children }) { return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>; }

export default function StudioWorkflow() {
    const [tab, setTab] = useState("inquiries");
    const [leads, setLeads] = useState([]);
    const [clients, setClients] = useState({});
    const [form, setForm] = useState(blank);
    const [selectedId, setSelectedId] = useState("");
    const [pendingShare, setPendingShare] = useState(null);
    const [policy, setPolicy] = useState({ timeZone: "America/Chicago", blockedWindows: [], bufferMinutes: 0, familyCalendarRequired: false });
    const [family, setFamily] = useState(null);
    const [calendars, setCalendars] = useState([]);
    const [calendarId, setCalendarId] = useState("");
    const [writeCalendarId, setWriteCalendarId] = useState("");
    const [designFile, setDesignFile] = useState(null);
    const [designMessage, setDesignMessage] = useState("");
    const [slot, setSlot] = useState({ date: "", time: "", durationMinutes: 120 });
    const [slotCheck, setSlotCheck] = useState(null);
    const [supply, setSupply] = useState([]);
    const [offers, setOffers] = useState([]);
    const [offer, setOffer] = useState({ inventoryItemId: "", supplier: "", summary: "", price: "", url: "", expires: "" });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [searchParams, setSearchParams] = useSearchParams();
    const navigate = useNavigate();
    const selected = leads.find((lead) => lead.id === selectedId);
    useEffect(() => {
        if (selected?.stage) setForm((previous) => ({ ...previous, stage: selected.stage }));
        setSlotCheck(null);
    }, [selected?.stage]);
    useEffect(() => {
        const fail = () => setError("Unable to load studio workflow. Please try again.");
        const cleanup = [service.subscribeLeads(setLeads, fail), service.subscribePolicy(setPolicy, fail), service.subscribeFamily(setFamily, fail)];
        loadClientDirectory().then(setClients).catch(fail);
        service.supplyReview().then((result) => setSupply(result.items)).catch(fail);
        service.listOffers().then(setOffers).catch(fail);
        return () => cleanup.forEach((unsubscribe) => unsubscribe());
    }, []);
    useEffect(() => {
        if (!nativeStudioTools() || searchParams.get("intake") !== "1") return;
        StudioTools.pendingInquiry().then((pending) => {
            if (!pending.id || !pending.text) return;
            setPendingShare(pending); setSelectedId(""); setForm({ ...blank(), source: "other", summary: pending.text.slice(0, 5000) }); setTab("inquiries");
            setNotice(`Shared text is a draft. ${pending.text.length > 5000 ? "Only the first 5,000 characters were imported. " : ""}Review it, choose the source and client, then save the inquiry. Nothing has been sent to anyone.`);
        }).catch(() => setError("Unable to read the shared inquiry. Paste its text below instead."));
    }, [searchParams]);
    const run = async (action) => {
        setBusy(true); setError(""); setNotice("");
        try { await action(); } catch (reason) { setError(reason.message || "Unable to complete this action."); } finally { setBusy(false); }
    };
    const update = (key, value) => setForm((previous) => ({ ...previous, [key]: value }));
    const openLead = (lead) => {
        setSelectedId(lead.id); setPendingShare(null); setDesignFile(null); setSlotCheck(null);
        setForm({ ...blank(), ...lead, quoteDollars: lead.quoteCents ? (lead.quoteCents / 100).toFixed(2) : "" });
    };
    const saveLead = () => run(async () => {
        const result = await service.saveLead({ ...form, id: selectedId || undefined, quoteCents: Math.round(Number(form.quoteDollars || 0) * 100) });
        setSelectedId(result.id);
        if (pendingShare) { await StudioTools.acknowledgeInquiry({ id: pendingShare.id }); setPendingShare(null); setSearchParams({}, { replace: true }); }
        setNotice("Inquiry saved. No client reply, booking, or purchase was made.");
    });
    const checkSlot = () => run(async () => {
        await service.refreshSelectedCalendar(policy.timeZone);
        setSlotCheck(await service.checkSlot(slot));
    });
    const schedule = () => run(async () => {
        if (!window.confirm(`Confirm the appointment for ${selected?.clientName} on ${slot.date} at ${slot.time}?`)) return;
        await service.refreshSelectedCalendar(policy.timeZone);
        await service.scheduleLead({ ...slot, leadId: selectedId });
        setSlotCheck(null); setNotice("Appointment confirmed. Review it in Appointments.");
    });
    const sendDesign = () => run(async () => {
        const storagePath = await service.uploadDesign(designFile, selected.clientId);
        await service.sendDesign({ leadId: selectedId, storagePath, message: designMessage });
        setDesignFile(null); setDesignMessage(""); setNotice("Design sent to this client's app conversation for approval.");
    });
    const saveOffer = () => run(async () => {
        if (!supply.some((item) => item.id === offer.inventoryItemId) || !offer.supplier.trim() || !offer.summary.trim()) throw new Error("Choose one of your inventory supplies, a supplier, and offer details.");
        const url = new URL(offer.url);
        if (url.protocol !== "https:") throw new Error("Use an HTTPS supplier/product link.");
        const priceCents = Math.round(Number(offer.price) * 100);
        if (!Number.isInteger(priceCents) || priceCents < 0 || !offer.price.trim()) throw new Error("Enter the offer's price.");
        await service.saveOffer({ inventoryItemId: offer.inventoryItemId, supplier: offer.supplier.trim().slice(0, 150), summary: offer.summary.trim().slice(0, 2000), priceCents, url: url.href, expires: offer.expires });
        setOffers(await service.listOffers()); setNotice("Offer saved for review. No order was placed.");
    });
    return <div className="min-w-0 max-w-6xl mx-auto">
        <PageHeader accent="Studio tools" title="Studio workflow" subtitle="Collect inquiries, prepare designs, check family time, and review supplies." />
        <p className="text-sm text-muted-foreground mb-5">No paid AI is enabled. These tools use your saved rules and records. You approve every booking, client message/design, and purchase. Outside inboxes are not automatically monitored.</p>
        <div className="flex gap-2 mb-6 overflow-x-auto">{[["inquiries", "Inquiries & designs", ClipboardList], ["calendar", "Rules & family calendar", Calendar], ["supplies", "Supplies & offers", Package]].map(([id, label, Icon]) => <Button key={id} variant={tab === id ? "default" : "outline"} onClick={() => setTab(id)} className="shrink-0 gap-2"><Icon className="w-4 h-4" />{label}</Button>)}</div>
        {error && <p role="alert" className="border border-destructive/30 rounded-lg p-4 mb-4 text-destructive">{error}</p>}
        {notice && <p role="status" className="border border-primary/30 rounded-lg p-4 mb-4">{notice}</p>}
        {tab === "inquiries" && <div className="space-y-5">
            <div className="flex flex-wrap gap-2">{Object.entries(stageNames).map(([stage, label]) => <span key={stage} className="rounded-md border border-border p-2 text-sm">{label}: {leads.filter((lead) => lead.stage === stage).length}</span>)}</div>
            <p className="text-sm text-muted-foreground">On Android, select inquiry text in another app and use Share → The Ninth Tide when available, or paste it here. Save a shared draft before sharing another. Screenshots and private inbox histories are not imported automatically.</p>
            {nativeStudioTools() && <Button variant="outline" onClick={() => setSearchParams({ intake: "1" })}>Load shared inquiry draft</Button>}
            {pendingShare && <Button variant="outline" disabled={busy} onClick={() => run(async () => { await StudioTools.acknowledgeInquiry({ id: pendingShare.id }); setPendingShare(null); setForm(blank()); setSearchParams({}, { replace: true }); setNotice("Shared draft discarded from this phone."); })}>Discard shared draft</Button>}
            <Button variant="outline" onClick={() => { setSelectedId(""); setForm(blank()); setPendingShare(null); setSlotCheck(null); }}><Plus className="w-4 h-4 mr-2" />New inquiry</Button>
            <div className="grid md:grid-cols-[17rem_1fr] gap-5">
                <div className={`${selectedId ? "hidden md:block" : ""} space-y-2 max-h-[50vh] overflow-y-auto`} aria-label="Inquiry list">{leads.map((lead) => <button key={lead.id} onClick={() => openLead(lead)} className={`w-full p-4 border rounded-lg text-left ${lead.id === selectedId ? "border-primary bg-primary/10" : "border-border bg-card"}`}><p className="font-medium">{lead.clientName}</p><p className="text-sm text-accent">{stageNames[lead.stage]}</p><p className="text-sm text-muted-foreground line-clamp-2">{lead.lastInboundSummary || lead.summary}</p></button>)}{!leads.length && <p className="text-muted-foreground">No inquiries saved yet.</p>}</div>
                <section className="bg-card border border-border rounded-xl p-5 space-y-4">
                    {selectedId && <Button variant="outline" className="md:hidden" onClick={() => { setSelectedId(""); setForm(blank()); setSlotCheck(null); }}>Back to inquiries</Button>}
                    <h2 className="font-heading text-xl">{selectedId ? "Inquiry details" : "Capture an inquiry"}</h2>
                    <div className="grid sm:grid-cols-2 gap-4">
                        <Field label="Client name"><Input aria-label="Inquiry client name" value={form.clientName} onChange={(event) => update("clientName", event.target.value)} maxLength={150} /></Field>
                        <Field label="Source"><select aria-label="Inquiry source" className={selectStyle} value={form.source} onChange={(event) => update("source", event.target.value)}>{Object.entries(sources).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></Field>
                        <Field label="Contact or social handle"><Input aria-label="Inquiry contact" value={form.contact} onChange={(event) => update("contact", event.target.value)} maxLength={300} /></Field>
                        <Field label="Link registered client"><select aria-label="Linked client" className={selectStyle} value={form.clientId} onChange={(event) => update("clientId", event.target.value)}><option value="">Not linked yet</option>{Object.values(clients).filter((client) => client.role === "client").map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</select></Field>
                        <Field label="Stage"><select aria-label="Inquiry stage" className={selectStyle} value={form.stage} onChange={(event) => update("stage", event.target.value)}>{Object.entries(stageNames).map(([id, label]) => <option key={id} value={id} disabled={["awaiting_approval", "ready_to_schedule", "scheduled"].includes(id) && selected?.stage !== id}>{label}</option>)}</select></Field>
                        <Field label="Studio quote ($)"><Input aria-label="Studio quote" type="number" min="0" step="0.01" value={form.quoteDollars} onChange={(event) => update("quoteDollars", event.target.value)} /></Field>
                    </div>
                    <Field label="Tattoo inquiry / preparation notes"><Textarea aria-label="Inquiry summary" value={form.summary} onChange={(event) => update("summary", event.target.value)} maxLength={5000} /></Field>
                    <Field label="Special conditions requiring your review"><Textarea aria-label="Special conditions" value={form.specialConditions} onChange={(event) => { update("specialConditions", event.target.value); update("conditionsReviewed", false); }} maxLength={2000} /></Field>
                    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.conditionsReviewed} onChange={(event) => update("conditionsReviewed", event.target.checked)} />I have personally reviewed the special conditions.</label>
                    <Button disabled={busy || selected?.stage === "scheduled"} onClick={saveLead}><Save className="w-4 h-4 mr-2" />Save inquiry</Button>
                    {selected?.clientId && <Button variant="outline" className="ml-2" onClick={() => navigate(`/messages?client=${encodeURIComponent(selected.clientId)}`)}>Open client conversation</Button>}
                    {selectedId && selected?.stage !== "scheduled" && <>
                        <div className="border-t border-border pt-4 space-y-3"><h3 className="font-medium">Send a design for client approval</h3><p className="text-sm text-muted-foreground">Link and save the correct client first. Each send creates a new version; only the latest version can unlock scheduling.</p>
                            <Input aria-label="Design image" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setDesignFile(event.target.files?.[0] || null)} />
                            <Textarea aria-label="Design message" value={designMessage} onChange={(event) => setDesignMessage(event.target.value)} placeholder="Message to send with the design" maxLength={2000} />
                            <Button disabled={busy || !designFile || !selected?.clientId || selected.clientId !== form.clientId} onClick={sendDesign}><Send className="w-4 h-4 mr-2" />Send design for approval</Button>
                        </div>
                        <div className="border-t border-border pt-4 space-y-3"><h3 className="font-medium">Review and confirm an appointment</h3><p className="text-sm text-muted-foreground">Save the quote and special-condition review first. The linked client must approve the current design before confirmation.</p>
                            <div className="grid sm:grid-cols-3 gap-3"><Field label="Date"><Input aria-label="Proposed date" type="date" value={slot.date} onChange={(event) => { setSlot({ ...slot, date: event.target.value }); setSlotCheck(null); }} /></Field><Field label="Time"><Input aria-label="Proposed time" type="time" value={slot.time} onChange={(event) => { setSlot({ ...slot, time: event.target.value }); setSlotCheck(null); }} /></Field><Field label="Duration (minutes)"><Input aria-label="Proposed duration" type="number" min="15" max="720" step="15" value={slot.durationMinutes} onChange={(event) => { setSlot({ ...slot, durationMinutes: Number(event.target.value) }); setSlotCheck(null); }} /></Field></div>
                            <Button variant="outline" disabled={busy || !slot.date || !slot.time} onClick={checkSlot}>Check scheduling rules</Button>
                            {slotCheck && <p role="status" className="text-sm">{slotCheck.allowed ? "This time passes the current schedule checks. Your confirmation is still required." : slotCheck.reasons.join(" ")}</p>}
                            <Button className="ml-2" disabled={busy || !slotCheck?.allowed || selected?.stage !== "ready_to_schedule"} onClick={schedule}>Confirm appointment</Button>
                        </div>
                    </>}
                </section>
            </div>
        </div>}
        {tab === "calendar" && <div className="space-y-5">
            <section className="bg-card border border-border rounded-xl p-5 space-y-4"><h2 className="font-heading text-xl">Scheduling rules</h2>
                <div className="grid sm:grid-cols-2 gap-4"><Field label="Time zone"><Input aria-label="Scheduling time zone" value={policy.timeZone} onChange={(event) => setPolicy({ ...policy, timeZone: event.target.value })} /></Field><Field label="Buffer before and after (minutes)"><Input aria-label="Scheduling buffer" type="number" min="0" max="240" value={policy.bufferMinutes} onChange={(event) => setPolicy({ ...policy, bufferMinutes: Number(event.target.value) })} /></Field></div>
                <p className="text-sm text-muted-foreground">Blocked windows apply to openings and appointment approval, including buffers. An end time earlier than its start blocks overnight. Existing appointments are not moved automatically.</p>
                {policy.blockedWindows.map((rule, index) => <div key={index} className="p-4 border border-border rounded-lg space-y-3"><div className="flex flex-wrap gap-3">{weekdays.map((day, dayIndex) => <label key={day} className="flex items-center gap-1 text-sm"><input type="checkbox" checked={rule.days.includes(dayIndex + 1)} onChange={(event) => setPolicy({ ...policy, blockedWindows: policy.blockedWindows.map((entry, i) => i === index ? { ...entry, days: event.target.checked ? [...entry.days, dayIndex + 1] : entry.days.filter((value) => value !== dayIndex + 1) } : entry) })} />{day}</label>)}</div><div className="flex flex-wrap gap-3"><Input aria-label={`Blocked start ${index + 1}`} className="w-36" type="time" value={rule.start} onChange={(event) => setPolicy({ ...policy, blockedWindows: policy.blockedWindows.map((entry, i) => i === index ? { ...entry, start: event.target.value } : entry) })} /><Input aria-label={`Blocked end ${index + 1}`} className="w-36" type="time" value={rule.end} onChange={(event) => setPolicy({ ...policy, blockedWindows: policy.blockedWindows.map((entry, i) => i === index ? { ...entry, end: event.target.value } : entry) })} /><Button variant="outline" onClick={() => setPolicy({ ...policy, blockedWindows: policy.blockedWindows.filter((_, i) => i !== index) })}>Remove window</Button></div></div>)}
                <Button variant="outline" onClick={() => setPolicy({ ...policy, blockedWindows: [...policy.blockedWindows, { days: [1, 2, 3, 4, 5, 6, 7], start: "", end: "" }] })}>Add blocked window</Button>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={policy.familyCalendarRequired} onChange={(event) => setPolicy({ ...policy, familyCalendarRequired: event.target.checked })} />Require a fresh family-calendar check before scheduling.</label>
                <Button disabled={busy} onClick={() => run(async () => { await service.savePolicy(policy); setNotice("Scheduling rules saved. Existing appointments were not changed."); })}>Save scheduling rules</Button>
            </section>
            <section className="bg-card border border-border rounded-xl p-5 space-y-4"><h2 className="font-heading text-xl">FamilyWall through Android calendar</h2><p className="text-sm text-muted-foreground">In Android Settings, allow FamilyWall to access Calendar and verify its events appear in your phone's calendar. Then choose that calendar below. Event times and block categories are saved, not titles or descriptions. Only events with TK (or Totally Kyle) in the title or description block bookings; FamilyWall does not send member labels or colors to Android, so the marker is how a scheduled tattoo is recognized. Titles are checked on your phone only and never uploaded. Refresh after adding TK markers or installing an app update. Snapshots cover the next 90 days; protected scheduling outside that range is unavailable. Device calendars may lag FamilyWall; verify sync before relying on them.</p>
                <p className="text-sm">{family ? `Last snapshot: ${new Date(family.syncedAtMillis).toLocaleString()} (${Math.max(0, Math.round((Date.now() - family.syncedAtMillis) / 60000))} min old${Date.now() - family.syncedAtMillis > 15 * 60000 ? ", stale - bookings warn but allow" : ""}) · ${family.blocks?.length || 0} busy intervals` : "No family calendar has been synced."}</p>
                {nativeStudioTools() ? <><Button variant="outline" disabled={busy} onClick={() => run(async () => { const result = await StudioTools.calendars(); setCalendars(result.calendars); if (!result.calendars.length) setNotice("No visible Android calendars found. Check FamilyWall calendar permission and sync first."); })}>Choose Android calendar</Button>
                    {calendars.length > 0 && <div className="flex flex-wrap gap-3"><select aria-label="Family calendar" className={`${selectStyle} max-w-md`} value={calendarId} onChange={(event) => setCalendarId(event.target.value)}><option value="">Select the FamilyWall calendar</option>{calendars.map((calendar) => <option key={calendar.id} value={calendar.id}>{calendar.name}</option>)}</select><Button disabled={busy || !calendarId} onClick={() => run(async () => { const result = await service.syncCalendar(calendarId, policy.timeZone); setNotice(`Saved ${result.count} busy intervals. Calendar protection is now required; refresh again before confirming appointments.`); })}>Sync selected calendar</Button></div>}
                    <Button variant="outline" disabled={busy} onClick={() => run(async () => { await service.refreshSelectedCalendar(policy.timeZone); setNotice("Selected device calendar refreshed, if configured on this phone."); })}>Refresh saved calendar</Button>
                    <p className="text-sm text-muted-foreground">Booking write-back: approved appointments are also written as "TK client" events to the calendar you pick here (choose the Google Family calendar; FamilyWall calendars are read-only). Pick it once, then test with a booking.</p>
                    {calendars.length > 0 && <div className="flex flex-wrap gap-3"><select aria-label="Write-back calendar" className={`${selectStyle} max-w-md`} value={writeCalendarId} onChange={(event) => setWriteCalendarId(event.target.value)}><option value="">Select write-back calendar</option>{calendars.filter((calendar) => (calendar.accessLevel || 0) >= 500).map((calendar) => <option key={calendar.id} value={calendar.id}>{calendar.name}{calendar.account ? ` (${calendar.account})` : ""}</option>)}</select><Button disabled={busy || !writeCalendarId} onClick={() => run(async () => { service.setWriteCalendar(writeCalendarId); setNotice("Write-back calendar saved. Approved bookings will now be written there as TK events."); })}>Save write-back calendar</Button></div>}
                </> : <p className="text-sm">Connect and refresh the calendar from your Android app. The saved busy intervals are then checked on web too. A snapshot older than 15 minutes warns but still allows scheduling (you get a studio alert to verify no TK conflict); older than 24 hours blocks until refreshed.</p>}
            </section>
        </div>}
        {tab === "supplies" && <div className="space-y-5">
            <section className="bg-card border border-border rounded-xl p-5 space-y-4"><h2 className="font-heading text-xl">Supply review</h2><p className="text-sm text-muted-foreground">Uses your inventory and the last 30 days of logged consumption. No email scanning, live price search, or purchases are performed. Estimates depend on complete stock and tattoo-session records.</p>{supply.map((item) => <div key={item.id} className="border-b border-border pb-3"><p className="font-medium">{item.name} {item.low && <span className="text-accent">· Reorder threshold reached</span>}</p><p className="text-sm text-muted-foreground">{item.needsReview ? "Review invalid or missing stock quantities." : `${item.quantity} ${item.unit} in stock. ${item.daysRemaining === null ? "Not enough consumption history to estimate runout." : `Estimated ${item.daysRemaining} days remaining at the last 30-day usage rate.`}`}</p></div>)}{!supply.length && <p>Add supplies and record consumption in Studio Intelligence first.</p>}<Button variant="outline" disabled={busy} onClick={() => run(async () => setSupply((await service.supplyReview()).items))}>Refresh supply review</Button></section>
            <section className="bg-card border border-border rounded-xl p-5 space-y-4"><h2 className="font-heading text-xl">Save a supplier promotion for a supply you use</h2><div className="grid sm:grid-cols-2 gap-4"><Field label="Your inventory supply"><select aria-label="Offer supply" className={selectStyle} value={offer.inventoryItemId} onChange={(event) => setOffer({ ...offer, inventoryItemId: event.target.value })}><option value="">Choose an existing supply</option>{supply.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field><Field label="Supplier"><Input aria-label="Offer supplier" value={offer.supplier} onChange={(event) => setOffer({ ...offer, supplier: event.target.value })} /></Field><Field label="Quoted offer price ($)"><Input aria-label="Offer price" type="number" min="0" step="0.01" value={offer.price} onChange={(event) => setOffer({ ...offer, price: event.target.value })} /></Field><Field label="Expires"><Input aria-label="Offer expiry" type="date" value={offer.expires} onChange={(event) => setOffer({ ...offer, expires: event.target.value })} /></Field></div><Input aria-label="Offer product link" type="url" placeholder="https://supplier.example/product" value={offer.url} onChange={(event) => setOffer({ ...offer, url: event.target.value })} /><Textarea aria-label="Offer details" placeholder="Paste the promotion, pack size, restrictions, and shipping details" value={offer.summary} onChange={(event) => setOffer({ ...offer, summary: event.target.value })} /><Button disabled={busy} onClick={saveOffer}>Save offer for review</Button>
                {offers.map((item) => <div key={item.id} className="border-t border-border pt-3"><p>{supply.find((stock) => stock.id === item.inventoryItemId)?.name || "Saved supply"} · {item.supplier} · {money(item.priceCents)}</p><p className="text-sm whitespace-pre-wrap text-muted-foreground">{item.summary}</p>{item.expires && <p className="text-sm">Expires {item.expires}{item.expires < new Date().toLocaleDateString("en-CA") ? " · Expired" : ""}</p>}{/^https:\/\//.test(item.url) && <a href={item.url} target="_blank" rel="noreferrer" className="text-sm underline text-accent">Review supplier offer</a>}<p className="text-xs text-muted-foreground">Verify pack size, availability, shipping, and tax with the supplier before ordering.</p></div>)}
            </section>
        </div>}
    </div>;
}
