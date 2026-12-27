import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Check, Gift, Image as ImageIcon, Loader2, Lock, MessageCircle, Send, Sparkles, Trash2, Users } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import ImageUploader from "@/components/ImageUploader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/AuthContext";
import { retainedAmount } from "@/lib/payments";
import { dataService } from "@/services/dataService";
import { partyService } from "@/services/partyService";
import { commerceService, redirectToCheckout } from "@/services/commerceService";

const POOL_GOAL = 45000;
const money = (cents) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format((Number(cents) || 0) / 100);
const time = (value) => value?.toDate?.()?.toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) || "Just now";

export default function TattooParty() {
    const { user, role } = useAuth();
    const staff = role === "admin" || role === "artist";
    const [loading, setLoading] = useState(true);
    const [allowed, setAllowed] = useState(false);
    const [memberName, setMemberName] = useState(user?.displayName || user?.email || "Member");
    const [messages, setMessages] = useState([]);
    const [suggestions, setSuggestions] = useState([]);
    const [dateVotes, setDateVotes] = useState([]);
    const [references, setReferences] = useState([]);
    const [rsvps, setRsvps] = useState([]);
    const [contributions, setContributions] = useState([]);
    const [message, setMessage] = useState("");
    const [suggestedDate, setSuggestedDate] = useState("");
    const [referenceDraft, setReferenceDraft] = useState({ imageUrl: "", title: "", notes: "" });
    const [contribution, setContribution] = useState("25");
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");
    const [partySettings, setPartySettings] = useState({ status: "active" });

    useEffect(() => {
        Promise.all([
            dataService.entities.Membership.filter({ ownerId: user.uid }).catch(() => []),
            dataService.entities.ClientProfile.filter({ ownerId: user.uid }).catch(() => []),
        ]).then(([memberships, profiles]) => {
            const profile = profiles?.[0];
            if (profile) setMemberName([profile.first_name, profile.last_name].filter(Boolean).join(" ") || memberName);
            setAllowed(staff || memberships?.some((item) => item.status === "active"));
            setLoading(false);
        });
    }, [memberName, staff, user.uid]);

    useEffect(() => {
        if (!allowed) return undefined;
        const onError = (reason) => setError(reason.message || "Unable to load the Tattoo Party.");
        const unsubscribers = [
            partyService.subscribeMessages(setMessages, onError),
            partyService.subscribeDateSuggestions(setSuggestions, onError),
            partyService.subscribeDateVotes(setDateVotes, onError),
            partyService.subscribeReferences(setReferences, onError),
            partyService.subscribeRsvps(setRsvps, onError),
            partyService.subscribeContributions(setContributions, onError),
            partyService.subscribeSettings(setPartySettings, onError),
        ];
        return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
    }, [allowed]);

    const paidContributions = contributions.filter((item) => retainedAmount(item) > 0);
    const poolTotal = paidContributions.reduce((sum, item) => sum + retainedAmount(item), 0);
    const poolPercent = Math.min(100, Math.round((poolTotal / POOL_GOAL) * 100));
    const myRsvp = rsvps.find((item) => item.ownerId === user.uid)?.status;
    const attendance = useMemo(() => ({
        attending: rsvps.filter((item) => item.status === "attending").length,
        maybe: rsvps.filter((item) => item.status === "maybe").length,
    }), [rsvps]);

    const run = async (key, action) => {
        setBusy(key);
        setError("");
        try {
            await action();
        } catch (reason) {
            setError(reason.message || "Unable to complete that action.");
        } finally {
            setBusy("");
        }
    };

    if (loading) return <div className="min-h-[400px] flex items-center justify-center"><Loader2 className="w-7 h-7 animate-spin text-accent" /></div>;
    if (!allowed) {
        return (
            <div className="p-6 md:p-10 max-w-3xl mx-auto">
                <PageHeader accent="Members only" title="Tattoo Party" subtitle="Monthly gatherings for the Order of the 9th Tide." />
                <div className="bg-card border border-border rounded-xl p-10 text-center">
                    <Lock className="w-10 h-10 text-muted-foreground mx-auto mb-4" />
                    <h2 className="font-heading text-2xl">Active Membership Required</h2>
                    <p className="text-sm text-muted-foreground mt-2">Join the Order of the 9th Tide to access party planning, group chat, references, and the shared Tattoo Party Pool.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="p-6 md:p-10 max-w-7xl mx-auto">
            <PageHeader accent="Members only" title="Tattoo Party" subtitle="Plan the next gathering, share references, and build the Tattoo Party Pool together." />
            {error && <p className="mb-5 p-3 rounded-lg border border-destructive/30 bg-destructive/5 text-sm text-destructive">{error}</p>}
            {partySettings.status === "cancelled" && <div className="mb-5 p-5 rounded-xl border border-destructive/30 bg-destructive/5"><h2 className="font-heading text-xl text-destructive">Tattoo Party Cancelled</h2><p className="text-sm text-muted-foreground mt-1">{partySettings.reason || "The studio has cancelled the upcoming Tattoo Party."}</p></div>}

            <div className="grid lg:grid-cols-[1.1fr_0.9fr] gap-5 mb-5">
                <section className="bg-gradient-to-br from-accent/10 via-card to-primary/10 border border-accent/20 rounded-2xl p-6">
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <p className="text-xs uppercase tracking-[0.2em] text-accent">Tattoo Party Pool</p>
                            <p className="font-heading text-4xl mt-2">{money(poolTotal)} <span className="text-lg text-muted-foreground">/ {money(POOL_GOAL)}</span></p>
                            <p className="text-sm text-muted-foreground mt-2">When the pool reaches $450, members have funded the next Tattoo Party event. Holiday and promotional specials remain separate.</p>
                        </div>
                        <Gift className="w-8 h-8 text-accent shrink-0" />
                    </div>
                    <div className="h-3 rounded-full bg-muted overflow-hidden mt-5"><div className="h-full bg-gradient-to-r from-accent to-primary transition-all" style={{ width: `${poolPercent}%` }} /></div>
                    <div className="flex items-center gap-2 mt-4">
                        {!staff && <><Input type="number" min="5" max="450" step="1" value={contribution} onChange={(event) => setContribution(event.target.value)} className="w-28" />
                        <Button disabled={busy === "contribute" || partySettings.status === "cancelled"} onClick={() => run("contribute", async () => redirectToCheckout(await commerceService.createPartyContributionCheckout(Number(contribution))))}>
                            {busy === "contribute" ? <Loader2 className="w-4 h-4 animate-spin" /> : "Contribute"}
                        </Button></>}
                        <span className="ml-auto text-xs text-muted-foreground">{poolPercent}% funded</span>
                    </div>
                    {paidContributions.length > 0 && <div className="mt-5 pt-4 border-t border-border/70 flex flex-wrap gap-2">
                        {paidContributions.map((item) => <span key={item.id} className="px-2.5 py-1 rounded-full bg-muted text-xs">{item.memberName}: {money(retainedAmount(item))}</span>)}
                    </div>}
                </section>

                <section className="bg-card border border-border rounded-xl p-6">
                    <h2 className="font-heading text-xl flex items-center gap-2"><Users className="w-5 h-5 text-primary" /> Are You Attending?</h2>
                    <p className="text-sm text-muted-foreground mt-1">{attendance.attending} attending · {attendance.maybe} maybe</p>
                    {!staff && <div className="grid grid-cols-3 gap-2 mt-5">
                        {[["attending", "Attending"], ["maybe", "Maybe"], ["not_attending", "Can't Go"]].map(([value, label]) => (
                            <Button key={value} variant={myRsvp === value ? "default" : "outline"} size="sm" onClick={() => run("rsvp", () => partyService.setRsvp({ status: value, memberName }))}>{label}</Button>
                        ))}
                    </div>}
                    <div className="mt-5 space-y-2 max-h-32 overflow-y-auto">
                        {rsvps.filter((item) => item.status !== "not_attending").map((item) => <div key={item.id} className="flex items-center justify-between text-sm"><span>{item.memberName}</span><span className="text-xs text-muted-foreground capitalize">{item.status}</span></div>)}
                    </div>
                </section>
            </div>

            <div className="grid lg:grid-cols-2 gap-5 mb-5">
                <section className="bg-card border border-border rounded-xl p-6">
                    <h2 className="font-heading text-xl flex items-center gap-2"><CalendarDays className="w-5 h-5 text-accent" /> Suggest a Date</h2>
                    <p className="text-sm text-muted-foreground mt-1">Use the calendar while the recurring party date is still being decided.</p>
                    {!staff && <div className="flex gap-2 mt-4"><Input type="date" value={suggestedDate} onChange={(event) => setSuggestedDate(event.target.value)} /><Button disabled={!suggestedDate || busy === "date"} onClick={() => run("date", async () => { await partyService.suggestDate({ date: suggestedDate, memberName }); setSuggestedDate(""); })}>Suggest</Button></div>}
                    <div className="mt-5 space-y-2">
                        {suggestions.length ? suggestions.map((item) => {
                            const votes = dateVotes.filter((vote) => vote.suggestionId === item.id);
                            const myVote = votes.some((vote) => vote.ownerId === user.uid);
                            return <div key={item.id} className="flex items-center justify-between gap-3 p-3 rounded-lg bg-muted/40">
                                <div><span className="text-sm">{new Date(`${item.date}T12:00:00`).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</span><p className="text-xs text-muted-foreground mt-0.5">Suggested by {item.memberName}</p></div>
                                {!staff && <Button variant={myVote ? "default" : "outline"} size="sm" className="shrink-0 gap-1.5" disabled={busy === `vote-${item.id}`} onClick={() => run(`vote-${item.id}`, () => partyService.setDateVote({ suggestionId: item.id, voted: !myVote }))}><Check className="w-3.5 h-3.5" /> {myVote ? "Agreed" : "Agree"} · {votes.length}</Button>}
                                {staff && <span className="text-xs text-muted-foreground">{votes.length} vote{votes.length === 1 ? "" : "s"}</span>}
                            </div>;
                        }) : <p className="text-sm text-muted-foreground">No dates suggested yet.</p>}
                    </div>
                </section>

                <section className="bg-card border border-border rounded-xl p-6 flex flex-col min-h-96">
                    <h2 className="font-heading text-xl flex items-center gap-2"><MessageCircle className="w-5 h-5 text-primary" /> Party Group Text</h2>
                    <div className="flex-1 mt-4 space-y-3 max-h-72 overflow-y-auto pr-1">
                        {messages.length ? messages.map((item) => <div key={item.id} className={`flex ${item.ownerId === user.uid ? "justify-end" : "justify-start"}`}><div className={`max-w-[85%] rounded-xl px-3 py-2 ${item.ownerId === user.uid ? "bg-primary text-primary-foreground" : "bg-muted"}`}><p className="text-[11px] opacity-70 mb-1">{item.senderName} · {time(item)}</p><p className="text-sm whitespace-pre-wrap">{item.body}</p></div></div>) : <p className="text-sm text-muted-foreground">Start the party conversation.</p>}
                    </div>
                    <div className="flex gap-2 mt-4">
                        <Textarea value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Message the party group…" className="min-h-10 max-h-24" />
                        <Button size="icon" disabled={!message.trim() || busy === "message"} onClick={() => run("message", async () => { await partyService.sendMessage({ body: message, senderName: memberName }); setMessage(""); })}><Send className="w-4 h-4" /></Button>
                    </div>
                </section>
            </div>

            <section className="bg-card border border-border rounded-xl p-6">
                <h2 className="font-heading text-xl flex items-center gap-2"><ImageIcon className="w-5 h-5 text-accent" /> Party Reference Pool</h2>
                <p className="text-sm text-muted-foreground mt-1">Each reference stays labeled with the member it belongs to.</p>
                {!staff && <div className="grid md:grid-cols-[12rem_1fr] gap-4 mt-5 p-4 rounded-xl border border-border bg-muted/20">
                    <ImageUploader variant="grid" category="party-references" label="Upload reference" onUpload={(imageUrl) => setReferenceDraft((current) => ({ ...current, imageUrl }))} />
                    <div className="space-y-3">
                        <Input placeholder="Tattoo reference title" value={referenceDraft.title} onChange={(event) => setReferenceDraft((current) => ({ ...current, title: event.target.value }))} />
                        <Textarea placeholder="Placement, size, or notes" value={referenceDraft.notes} onChange={(event) => setReferenceDraft((current) => ({ ...current, notes: event.target.value }))} />
                        <Button disabled={!referenceDraft.imageUrl || !referenceDraft.title.trim() || busy === "reference"} onClick={() => run("reference", async () => { await partyService.addReference({ ...referenceDraft, memberName }); setReferenceDraft({ imageUrl: "", title: "", notes: "" }); })}>Add to Reference Pool</Button>
                    </div>
                </div>}
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 mt-5">
                    {references.map((item) => <article key={item.id} className="rounded-xl overflow-hidden border border-border bg-muted/20">
                        <img src={item.imageUrl} alt={item.title} className="w-full aspect-square object-cover" />
                        <div className="p-4"><div className="flex items-start justify-between gap-2"><div><p className="font-medium">{item.title}</p><p className="text-xs text-accent mt-0.5">{item.memberName}</p></div>{(item.ownerId === user.uid || staff) && <button onClick={() => partyService.removeReference(item.id)} className="text-muted-foreground hover:text-destructive"><Trash2 className="w-4 h-4" /></button>}</div>{item.notes && <p className="text-xs text-muted-foreground mt-2">{item.notes}</p>}</div>
                    </article>)}
                </div>
                {!references.length && <div className="py-12 text-center text-muted-foreground"><Sparkles className="w-8 h-8 mx-auto mb-3" /><p className="text-sm">No party references yet.</p></div>}
            </section>
        </div>
    );
}
