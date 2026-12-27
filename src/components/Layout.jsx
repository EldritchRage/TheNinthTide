import React, { useState, useEffect } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { Menu } from "lucide-react";
import { dataService as base44 } from "@/services/dataService";
import { useAuth } from "@/lib/AuthContext";
import Sidebar from "./Sidebar";

export default function Layout() {
    const [profileChecked, setProfileChecked] = useState(false);
    const [hasProfile, setHasProfile] = useState(false);
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const navigate = useNavigate();
    const { user } = useAuth();

    useEffect(() => {
        const checkProfile = async () => {
            try {
                const profiles = await base44.entities.ClientProfile.filter({ ownerId: user.uid });
                setHasProfile(profiles && profiles.length > 0);
            } catch {
                setHasProfile(false);
            }
            setProfileChecked(true);
        };
        checkProfile();
    }, [user.uid]);

    useEffect(() => {
        if (profileChecked && !hasProfile) {
            navigate("/onboarding", { replace: true });
        }
    }, [profileChecked, hasProfile, navigate]);

    if (!profileChecked) {
        return (
            <div className="fixed inset-0 flex items-center justify-center bg-background">
                <div className="relative">
                    <div className="w-10 h-10 border-2 border-accent/20 border-t-accent rounded-full animate-spin" />
                </div>
            </div>
        );
    }

    return (
        <div className="flex h-screen bg-background overflow-hidden">
            <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
            <main className="flex-1 min-w-0 overflow-y-auto scrollbar-thin rune-bg">
                <div className="lg:hidden flex items-center justify-between px-4 py-3 border-b border-border glass sticky top-0 z-30">
                    <button
                        aria-label="Open navigation"
                        onClick={() => setSidebarOpen(true)}
                        className="p-2 -ml-2 text-muted-foreground hover:text-foreground transition-colors"
                    >
                        <Menu className="w-5 h-5" />
                    </button>
                    <span className="font-heading text-lg tracking-[0.15em]">DROWNED GOD</span>
                    <div className="w-9" />
                </div>
                {import.meta.env.VITE_PRIVATE_BETA === "true" && (
                    <div role="note" className="border-b border-accent/30 bg-accent/10 px-6 py-3 text-sm text-foreground">
                        <strong>Private beta.</strong> Use sample details and placeholder images. Do not upload real identification or medical information.
                        {import.meta.env.VITE_PAYMENT_MODE === "test" && " Payments use Stripe test mode. Use test cards only."}
                    </div>
                )}
                <Outlet />
            </main>
        </div>
    );
}
