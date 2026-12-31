import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Loader2, MessageSquare, Send, UserRound } from "lucide-react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import PageHeader from "@/components/PageHeader";
import { useAuth } from "@/lib/AuthContext";
import DesignApprovalCard from "@/components/DesignApprovalCard";
import {
    loadClientDirectory,
    markClientThreadRead,
    markStudioThreadRead,
    sendClientMessage,
    sendStudioReply,
    subscribeToClientThread,
    subscribeToStudioInbox,
} from "@/services/messagingService";

function messageTime(message) {
    const date = message.createdAt?.toDate?.();
    return date ? new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date) : "Sending…";
}

function MessageBubble({ message, staffView }) {
    const sentByStudio = message.direction === "outbound";
    const mine = staffView ? sentByStudio : !sentByStudio;
    return (
        <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[82%] rounded-2xl px-4 py-3 text-base md:text-sm ${mine ? "bg-primary text-primary-foreground rounded-br-md" : "bg-muted rounded-bl-md"}`}>
                <p className="whitespace-pre-wrap break-words">{message.body}</p>
                {message.designApprovalId && <DesignApprovalCard id={message.designApprovalId} staffView={staffView} />}
                <p className={`mt-1.5 text-xs ${mine ? "text-primary-foreground/65" : "text-muted-foreground"}`}>
                    {messageTime(message)}
                </p>
            </div>
        </div>
    );
}

function Composer({ onSend, disabled = false, placeholder = "Write a message…" }) {
    const [body, setBody] = useState("");
    const [sending, setSending] = useState(false);
    const [error, setError] = useState("");

    const submit = async (event) => {
        event.preventDefault();
        if (!body.trim() || disabled) return;
        setSending(true);
        setError("");
        try {
            await onSend(body.trim());
            setBody("");
        } catch (err) {
            setError(err.message || "Unable to send. Your message has been kept so you can retry.");
        } finally {
            setSending(false);
        }
    };

    return (
        <form onSubmit={submit} className="border-t border-border p-4 flex flex-wrap gap-3 items-end">
            <Textarea
                aria-label="Message"
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder={placeholder}
                disabled={disabled}
                className="min-h-12 max-h-32 flex-1"
            />
            <Button type="submit" aria-label="Send message" size="icon" disabled={sending || disabled || !body.trim()}>
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </Button>
            {error && <p role="alert" className="w-full text-sm text-destructive">{error}</p>}
        </form>
    );
}

function EmptyThread({ staffView }) {
    return (
        <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground px-6">
            <MessageSquare className="w-9 h-9 mb-3 opacity-60" />
            <p>{staffView ? "Select a client conversation." : "Start a private conversation with the studio."}</p>
        </div>
    );
}

function ClientMessages({ user }) {
    const [messages, setMessages] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => subscribeToClientThread(user.uid, (items) => {
        setMessages(items);
        setLoading(false);
        markClientThreadRead(items).catch(() => {});
    }, (err) => {
        setError(err.message || "Unable to load messages.");
        setLoading(false);
    }), [user.uid]);

    return (
        <div className="bg-card border border-border rounded-xl overflow-hidden">
            <div className="h-[55vh] min-h-96 overflow-y-auto p-5 space-y-3">
                {loading ? <Loader2 className="w-5 h-5 animate-spin mx-auto mt-12" /> :
                    messages.length ? messages.map((message) => <MessageBubble key={message.id} message={message} staffView={false} />) :
                        <EmptyThread staffView={false} />}
            </div>
            <Composer onSend={(body) => sendClientMessage(body, user)} />
            {error && <p className="px-4 pb-4 text-sm text-destructive">{error}</p>}
        </div>
    );
}

function StudioInbox({ user }) {
    const [messages, setMessages] = useState([]);
    const [clients, setClients] = useState({});
    const [searchParams] = useSearchParams();
    const selectedClientId = searchParams.get("client") || "";
    const navigate = useNavigate();
    const location = useLocation();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        loadClientDirectory().then(setClients).catch(() => {});
        return subscribeToStudioInbox((items) => {
            setMessages(items);
            setLoading(false);
        }, (err) => {
            setError(err.message || "Unable to load the studio inbox.");
            setLoading(false);
        });
    }, []);

    const conversations = useMemo(() => {
        const grouped = new Map();
        messages.forEach((message) => {
            const current = grouped.get(message.ownerId) || { clientId: message.ownerId, messages: [], unread: 0 };
            current.messages.push(message);
            if (message.direction === "inbound" && !message.readByStudio) current.unread += 1;
            current.latest = message;
            grouped.set(message.ownerId, current);
        });
        return [...grouped.values()].sort((a, b) => {
            const left = a.latest?.createdAt?.toMillis?.() ?? 0;
            const right = b.latest?.createdAt?.toMillis?.() ?? 0;
            return right - left;
        });
    }, [messages]);

    const selectedMessages = useMemo(
        () => messages.filter((message) => message.ownerId === selectedClientId),
        [messages, selectedClientId],
    );

    useEffect(() => {
        if (selectedMessages.length) markStudioThreadRead(selectedMessages).catch(() => {});
    }, [selectedMessages]);

    const selectedClient = clients[selectedClientId];

    return (
        <div className="bg-card border border-border rounded-xl overflow-hidden min-h-[60vh]">
            <aside aria-label="Client conversations" className={`${selectedClientId ? "hidden" : ""} max-h-[70dvh] overflow-y-auto`}>
                <div className="px-4 py-3 border-b border-border">
                    <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Client conversations</p>
                </div>
                {loading && <Loader2 className="w-5 h-5 animate-spin mx-auto mt-8" />}
                {!loading && !conversations.length && <p className="p-5 text-sm text-muted-foreground">No client messages yet.</p>}
                {conversations.map((conversation) => {
                    const client = clients[conversation.clientId];
                    const selected = conversation.clientId === selectedClientId;
                    return (
                        <button
                            key={conversation.clientId}
                            type="button"
                            onClick={() => navigate(`/messages?client=${encodeURIComponent(conversation.clientId)}`, { state: { fromInbox: true } })}
                            className={`w-full text-left px-4 py-4 border-b border-border/70 transition-colors ${selected ? "bg-primary/10" : "hover:bg-muted/50"}`}
                        >
                            <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-full bg-muted overflow-hidden flex items-center justify-center shrink-0">
                                    {client?.photoURL ? (
                                        <img src={client.photoURL} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                        <UserRound className="w-4 h-4" />
                                    )}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                        <p className="text-base font-medium truncate">{client?.name || conversation.latest?.senderName || "Client"}</p>
                                        {conversation.unread > 0 && <span className="ml-auto min-w-5 h-5 px-1.5 rounded-full bg-accent text-accent-foreground text-[10px] flex items-center justify-center">{conversation.unread}</span>}
                                    </div>
                                    <p className="text-sm text-muted-foreground truncate mt-1">{conversation.latest?.body}</p>
                                </div>
                            </div>
                        </button>
                    );
                })}
            </aside>
            {selectedClientId && <section aria-label="Client conversation" className="flex flex-col min-w-0 h-[calc(100dvh-15rem)] min-h-96 md:h-[65vh]">
                <div className="px-4 py-3 border-b border-border min-h-16 flex items-center gap-3">
                    <Button variant="ghost" size="sm" aria-label="Back to inbox" onClick={() => location.state?.fromInbox ? navigate(-1) : navigate("/messages", { replace: true })}>
                        <ArrowLeft className="w-4 h-4 mr-2" />Inbox
                    </Button>
                    {selectedClientId ? (
                        <div>
                            <p className="font-medium">{selectedClient?.name || "Client conversation"}</p>
                            {selectedClient?.email && <p className="text-xs text-muted-foreground">{selectedClient.email}</p>}
                        </div>
                    ) : <p className="text-sm text-muted-foreground">Studio messages</p>}
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3" role="log" aria-label="Conversation messages">
                    {selectedMessages.length ? selectedMessages.map((message) => <MessageBubble key={message.id} message={message} staffView />) : <EmptyThread staffView />}
                </div>
                <Composer
                    key={selectedClientId}
                    disabled={!selectedClientId}
                    placeholder={selectedClientId ? "Reply to this client…" : "Select a client to reply"}
                    onSend={(body) => sendStudioReply(selectedClientId, body, user)}
                />
            </section>}
            {error && <p className="md:col-span-2 px-4 pb-4 text-sm text-destructive">{error}</p>}
        </div>
    );
}

export default function Messages() {
    const { user, role } = useAuth();
    const [searchParams] = useSearchParams();
    const staffView = role === "admin" || role === "artist";
    const viewingThread = staffView && Boolean(searchParams.get("client"));
    return (
        <div className={`${viewingThread ? "p-4" : "p-6"} md:p-10 max-w-6xl mx-auto`}>
            {!viewingThread && <PageHeader
                accent={staffView ? "Artist" : "Private channel"}
                title={staffView ? "Studio Inbox" : "Messages"}
                subtitle={staffView ? "Read and reply to client conversations." : "Talk directly with the studio."}
            />}
            {staffView ? <StudioInbox user={user} /> : <ClientMessages user={user} />}
        </div>
    );
}
