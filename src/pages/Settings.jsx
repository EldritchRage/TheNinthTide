import React, { useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";
import {
    User,
    Bell,
    Shield,
    LogOut,
    Mail,
} from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { requestPasswordReset } from "@/services/authService";
import { useNavigate } from "react-router-dom";
import { connectAdminPush, removeAdminPush, supportsAndroidPush } from "@/services/studioAlertsService";

export default function Settings() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const [pushBusy, setPushBusy] = useState(false);
    const [pushMessage, setPushMessage] = useState("");
    const configurePush = async (enabled) => {
        setPushBusy(true);
        setPushMessage("");
        try {
            if (enabled) {
                const granted = await connectAdminPush(user.uid, navigate, true);
                setPushMessage(granted ? "This phone is registered for new-account notifications." : "Notifications are blocked. Allow them in Android Settings for The Ninth Tide, then try again.");
            } else {
                await removeAdminPush(user.uid);
                setPushMessage("New-account push notifications disabled on this phone.");
            }
        } catch (error) {
            setPushMessage(error.message || "Unable to update notification settings.");
        } finally { setPushBusy(false); }
    };
    const [resetBusy, setResetBusy] = useState(false);
    const [resetMessage, setResetMessage] = useState("");
    const resetPassword = async () => {
        setResetBusy(true);
        setResetMessage("");
        try {
            await requestPasswordReset(user.email);
            setResetMessage("Password reset email sent. Check your inbox and spam folder. If you use Google sign-in, manage your password through Google.");
        } catch {
            setResetMessage("Unable to send the reset email. Please try again shortly.");
        } finally {
            setResetBusy(false);
        }
    };

    const handleLogout = async () => {
        await logout();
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
                        <Button variant="outline" size="sm" onClick={resetPassword} disabled={resetBusy || !user?.email}>
                            {resetBusy ? "Sending…" : "Send Password Reset Email"}
                        </Button>
                        {resetMessage && <p role="status" className="text-xs text-muted-foreground">{resetMessage}</p>}
                    </div>
                </div>

                <div className="bg-card border border-border rounded-xl p-6">
                    <div className="flex items-center gap-2 mb-2">
                        <Bell className="w-4 h-4 text-accent" />
                        <h3 className="font-heading text-lg">Notifications</h3>
                    </div>
                    {user?.role === "admin" ? <div className="space-y-3">
                        <p className="text-xs text-muted-foreground">New accounts appear in Studio alerts. Android admins can also receive notifications while the app is closed. Message and appointment push notifications are not enabled yet.</p>
                        <Button variant="outline" size="sm" onClick={() => navigate("/studio-alerts")}>Open Studio alerts</Button>
                        {supportsAndroidPush() && <div className="flex flex-wrap gap-2">
                            <Button size="sm" disabled={pushBusy} onClick={() => configurePush(true)}>{pushBusy ? "Updating…" : "Enable account alerts on this phone"}</Button>
                            <Button variant="outline" size="sm" disabled={pushBusy} onClick={() => configurePush(false)}>Disable on this phone</Button>
                        </div>}
                        {pushMessage && <p role="status" className="text-sm text-muted-foreground">{pushMessage}</p>}
                    </div> : <p className="text-xs text-muted-foreground">Check Appointments and Messages in the app for updates. Client email and push notifications are not enabled yet.</p>}

                </div>

                <div className="bg-card border border-border rounded-xl p-6">
                    <div className="flex items-center gap-2 mb-2">
                        <Shield className="w-4 h-4 text-accent" />
                        <h3 className="font-heading text-lg">Privacy & Data</h3>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                        The studio uses Firebase to store account and service information and Stripe to process payments.
                        Contact the studio through Messages to request access to or deletion of your data.
                        During beta, use sample information and placeholder images instead of real medical details or identification.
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
