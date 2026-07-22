import React, { useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import {
    User,
    Bell,
    Shield,
    LogOut,
    Mail,
    Palette,
    Calendar,
    Crown,
    MessageSquare,
} from "lucide-react";
import PageHeader from "@/components/PageHeader";

function Toggle({ enabled, onClick }) {
    return (
        <button
            onClick={onClick}
            className={`relative w-11 h-6 rounded-full transition-colors duration-200 ${enabled ? "bg-primary" : "bg-muted"}`}
        >
            <span
                className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${enabled ? "translate-x-5" : ""}`}
            />
        </button>
    );
}

function SettingRow({ icon: Icon, title, description, children }) {
    return (
        <div className="flex items-center justify-between py-4 border-b border-border last:border-0">
            <div className="flex items-start gap-3">
                <Icon className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                <div>
                    <p className="text-sm font-medium text-foreground">{title}</p>
                    {description && <p className="text-xs text-muted-foreground mt-0.5">{description}</p>}
                </div>
            </div>
            {children}
        </div>
    );
}

export default function Settings() {
    const { user } = useAuth();
    const [prefs, setPrefs] = useState({
        appointment_notifications: true,
        shop_announcements: true,
        membership_updates: true,
        message_notifications: true,
    });

    const togglePref = (key) => setPrefs((prev) => ({ ...prev, [key]: !prev[key] }));

    const handleLogout = async () => {
        await base44.auth.logout();
        window.location.href = "/login";
    };

    return (
        <div className="p-6 md:p-10 max-w-3xl mx-auto">
            <PageHeader
                accent="Configuration"
                title="Settings"
                subtitle="Manage your account, notifications, and preferences."
            />

            <div className="space-y-5">
                <div className="bg-card border border-border rounded-xl p-6">
                    <div className="flex items-center gap-2 mb-4">
                        <User className="w-4 h-4 text-accent" />
                        <h3 className="font-heading text-lg">Account</h3>
                    </div>
                    <div className="space-y-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2.5 rounded-lg bg-muted/50 border border-border">
                                <Mail className="w-4 h-4 text-muted-foreground" />
                            </div>
                            <div>
                                <p className="text-xs uppercase tracking-wider text-muted-foreground">Email Address</p>
                                <p className="text-sm text-foreground">{user?.email || "—"}</p>
                            </div>
                        </div>
                        <Button variant="outline" size="sm">Change Password</Button>
                    </div>
                </div>

                <div className="bg-card border border-border rounded-xl p-6">
                    <div className="flex items-center gap-2 mb-2">
                        <Bell className="w-4 h-4 text-accent" />
                        <h3 className="font-heading text-lg">Notifications</h3>
                    </div>
                    <SettingRow
                        icon={Calendar}
                        title="Appointment Notifications"
                        description="Get notified about new openings and appointment updates"
                    >
                        <Toggle enabled={prefs.appointment_notifications} onClick={() => togglePref("appointment_notifications")} />
                    </SettingRow>
                    <SettingRow
                        icon={Bell}
                        title="Shop Announcements"
                        description="Studio news, events, and announcements"
                    >
                        <Toggle enabled={prefs.shop_announcements} onClick={() => togglePref("shop_announcements")} />
                    </SettingRow>
                    <SettingRow
                        icon={Crown}
                        title="Membership Updates"
                        description="Renewal reminders and exclusive member content"
                    >
                        <Toggle enabled={prefs.membership_updates} onClick={() => togglePref("membership_updates")} />
                    </SettingRow>
                    <SettingRow
                        icon={MessageSquare}
                        title="Message Notifications"
                        description="New messages from the studio"
                    >
                        <Toggle enabled={prefs.message_notifications} onClick={() => togglePref("message_notifications")} />
                    </SettingRow>
                </div>

                <div className="bg-card border border-border rounded-xl p-6">
                    <div className="flex items-center gap-2 mb-2">
                        <Palette className="w-4 h-4 text-accent" />
                        <h3 className="font-heading text-lg">Display</h3>
                    </div>
                    <SettingRow
                        icon={Palette}
                        title="Dark Theme"
                        description="The studio portal is designed for dark mode"
                    >
                        <Toggle enabled={true} onClick={() => { }} />
                    </SettingRow>
                </div>

                <div className="bg-card border border-border rounded-xl p-6">
                    <div className="flex items-center gap-2 mb-2">
                        <Shield className="w-4 h-4 text-accent" />
                        <h3 className="font-heading text-lg">Privacy & Data</h3>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                        Your personal and medical information is stored securely and used only for tattoo services.
                        Drowned God Studio does not share your data with third parties. You may request data deletion at any time.
                    </p>
                </div>

                <div className="bg-destructive/5 border border-destructive/20 rounded-xl p-6">
                    <div className="flex items-center gap-2 mb-4">
                        <LogOut className="w-4 h-4 text-destructive" />
                        <h3 className="font-heading text-lg text-destructive">Session</h3>
                    </div>
                    <Button onClick={handleLogout} variant="outline" className="gap-2 text-destructive border-destructive/20 hover:bg-destructive/5">
                        <LogOut className="w-4 h-4" /> Sign Out
                    </Button>
                </div>
            </div>
        </div>
    );
}