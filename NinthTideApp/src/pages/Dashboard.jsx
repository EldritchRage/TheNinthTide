import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import {
    Calendar,
    Crown,
    MessageSquare,
    Bell,
    FileText,
    ShoppingBag,
    Upload,
    Image as ImageIcon,
    ArrowRight,
    Clock,
    Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const cardClass = "bg-card border border-border rounded-xl p-5 transition-all duration-300 hover:border-muted-foreground/20";

export default function Dashboard() {
    const [loading, setLoading] = useState(true);
    const [profile, setProfile] = useState(null);
    const [nextAppointment, setNextAppointment] = useState(null);
    const [membership, setMembership] = useState(null);
    const [messages, setMessages] = useState([]);
    const [notifications, setNotifications] = useState([]);
    const [recentTattoos, setRecentTattoos] = useState([]);
    const [hasConsent, setHasConsent] = useState(true);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const [profiles, appointments, memberships, msgs, notifs, tattoos, consents] = await Promise.all([
                    base44.entities.ClientProfile.filter({}),
                    base44.entities.Appointment.filter({ status: "approved" }, "date", 1).catch(() => []),
                    base44.entities.Membership.filter({}),
                    base44.entities.Message.filter({}, "-created_date", 3).catch(() => []),
                    base44.entities.Notification.filter({}, "-created_date", 3).catch(() => []),
                    base44.entities.CurrentTattooImage.list("-created_date", 4).catch(() => []),
                    base44.entities.ConsentForm.filter({}),
                ]);
                setProfile(profiles?.[0] || null);
                setNextAppointment(appointments?.[0] || null);
                setMembership(memberships?.[0] || null);
                setMessages(msgs || []);
                setNotifications(notifs || []);
                setRecentTattoos(tattoos || []);
                setHasConsent(consents && consents.length > 0);
            } catch (err) {
                // silent
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    if (loading) {
        return (
            <div className="flex items-center justify-center h-full min-h-[400px]">
                <div className="w-8 h-8 border-2 border-accent/20 border-t-accent rounded-full animate-spin" />
            </div>
        );
    }

    const firstName = profile?.first_name || "";

    return (
        <div className="p-6 md:p-10 max-w-7xl mx-auto">
            <div className="mb-8 animate-fade-in">
                <div className="flex items-center gap-2 mb-2">
                    <div className="w-8 h-px bg-accent/50" />
                    <span className="text-xs tracking-[0.25em] uppercase text-accent/70">Portal</span>
                </div>
                <h1 className="font-heading text-3xl md:text-4xl font-medium tracking-tight">
                    Welcome Back{firstName ? `, ${firstName}` : ""}
                </h1>
                <p className="mt-2 text-muted-foreground text-sm md:text-base">Your studio journey at a glance.</p>
            </div>

            {!hasConsent && (
                <div className="bg-accent/5 border border-accent/20 rounded-xl p-5 mb-6 flex items-center justify-between animate-fade-in">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-full bg-accent/10">
                            <FileText className="w-5 h-5 text-accent" />
                        </div>
                        <div>
                            <p className="text-sm font-medium text-foreground">Complete your digital consent form</p>
                            <p className="text-xs text-muted-foreground">Required before your first appointment</p>
                        </div>
                    </div>
                    <Link to="/consent">
                        <Button size="sm">Review & Sign</Button>
                    </Link>
                </div>
            )}

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                {[
                    { to: "/galleries", icon: Upload, label: "Upload Tattoo Photos" },
                    { to: "/galleries", icon: ImageIcon, label: "Upload References" },
                    { to: "/consent", icon: FileText, label: "View Consent Form" },
                    { to: "/merch", icon: ShoppingBag, label: "Shop Merchandise" },
                ].map((action, i) => (
                    <Link
                        key={i}
                        to={action.to}
                        className="group bg-card border border-border rounded-xl p-4 hover:border-accent/30 transition-all duration-300 animate-fade-in"
                        style={{ animationDelay: `${i * 50}ms` }}
                    >
                        <div className="p-2.5 rounded-lg bg-muted/50 border border-border w-fit mb-3 group-hover:bg-accent/10 group-hover:border-accent/20 transition-all">
                            <action.icon className="w-4 h-4 text-muted-foreground group-hover:text-accent transition-colors" />
                        </div>
                        <p className="text-sm font-medium text-foreground">{action.label}</p>
                    </Link>
                ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className={cardClass}>
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                            <Calendar className="w-4 h-4 text-primary" />
                            <h3 className="font-heading text-lg">Next Appointment</h3>
                        </div>
                        <Link to="/appointments" className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1">
                            View all <ArrowRight className="w-3 h-3" />
                        </Link>
                    </div>
                    {nextAppointment ? (
                        <div>
                            <p className="font-heading text-2xl text-foreground">
                                {new Date(nextAppointment.date).toLocaleDateString("en-US", { month: "long", day: "numeric" })}
                            </p>
                            <div className="flex items-center gap-1.5 text-sm text-muted-foreground mt-1">
                                <Clock className="w-3.5 h-3.5" />
                                {nextAppointment.time}
                                {nextAppointment.estimated_hours && (
                                    <span className="ml-2">· {nextAppointment.estimated_hours}h estimated</span>
                                )}
                            </div>
                            {nextAppointment.description && (
                                <p className="text-sm text-muted-foreground mt-3">{nextAppointment.description}</p>
                            )}
                        </div>
                    ) : (
                        <p className="text-sm text-muted-foreground py-4">No upcoming appointments. Check the appointments page for available slots.</p>
                    )}
                </div>

                <div className={cardClass}>
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                            <Crown className="w-4 h-4 text-accent" />
                            <h3 className="font-heading text-lg">Membership Status</h3>
                        </div>
                        <Link to="/membership" className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1">
                            Details <ArrowRight className="w-3 h-3" />
                        </Link>
                    </div>
                    {membership && membership.status === "active" ? (
                        <div>
                            <div className="flex items-center gap-2">
                                <span className="px-3 py-1 rounded-full bg-accent/10 text-accent text-xs font-medium uppercase tracking-wider">
                                    {membership.tier}
                                </span>
                                <span className="px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium">Active</span>
                            </div>
                            <p className="text-sm text-muted-foreground mt-3">
                                Renews {membership.renewal_date ? new Date(membership.renewal_date).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "—"}
                            </p>
                        </div>
                    ) : (
                        <div>
                            <p className="text-sm text-muted-foreground">No active membership.</p>
                            <Link to="/membership">
                                <Button variant="outline" size="sm" className="mt-3">Explore Membership</Button>
                            </Link>
                        </div>
                    )}
                </div>

                <div className={cardClass}>
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                            <MessageSquare className="w-4 h-4 text-primary" />
                            <h3 className="font-heading text-lg">Latest Messages</h3>
                        </div>
                        <Link to="/messages" className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1">
                            All <ArrowRight className="w-3 h-3" />
                        </Link>
                    </div>
                    {messages.length > 0 ? (
                        <div className="space-y-3">
                            {messages.map((msg) => (
                                <div key={msg.id} className="flex items-start gap-3">
                                    <div className={`w-1.5 h-1.5 rounded-full mt-2 shrink-0 ${msg.read ? "bg-muted-foreground/30" : "bg-primary"}`} />
                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm font-medium text-foreground truncate">{msg.subject}</p>
                                        <p className="text-xs text-muted-foreground truncate">{msg.body}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-sm text-muted-foreground py-4">No messages yet.</p>
                    )}
                </div>

                <div className={cardClass}>
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                            <Bell className="w-4 h-4 text-accent" />
                            <h3 className="font-heading text-lg">Shop Announcements</h3>
                        </div>
                    </div>
                    {notifications.length > 0 ? (
                        <div className="space-y-3">
                            {notifications.map((notif) => (
                                <div key={notif.id} className="flex items-start gap-3">
                                    <div className="w-1.5 h-1.5 rounded-full mt-2 shrink-0 bg-accent" />
                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm font-medium text-foreground">{notif.title}</p>
                                        <p className="text-xs text-muted-foreground line-clamp-2">{notif.body}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-sm text-muted-foreground py-4">No announcements at this time.</p>
                    )}
                </div>
            </div>

            {recentTattoos.length > 0 && (
                <div className="mt-6">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="font-heading text-lg">Recent Gallery Uploads</h3>
                        <Link to="/galleries" className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1">
                            View Gallery <ArrowRight className="w-3 h-3" />
                        </Link>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        {recentTattoos.map((img) => (
                            <div key={img.id} className="aspect-square rounded-lg overflow-hidden bg-muted border border-border">
                                <img src={img.image_url} alt={img.caption || ""} loading="lazy" className="w-full h-full object-cover" />
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}