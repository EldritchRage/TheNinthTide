import React, { useState, useEffect } from "react";
import { useAuth } from "@/lib/AuthContext";
import { base44 } from "@/api/base44Client";
import {
    Shield,
    Users,
    Calendar,
    ShoppingBag,
    MessageSquare,
    Image as ImageIcon,
    Lock,
    Loader2,
} from "lucide-react";
import CreateAvailability from "./admin/CreateAvailability";
import AdminAppointments from "./admin/AdminAppointments";
import AdminClients from "./admin/AdminClients";
import UploadDrownedGod from "./admin/UploadDrownedGod";
import AdminProducts from "./admin/AdminProducts";

const tabs = [
    { id: "overview", label: "Overview", icon: Shield },
    { id: "availability", label: "Create Availability", icon: Calendar },
    { id: "appointments", label: "Appointments", icon: Calendar },
    { id: "clients", label: "Clients", icon: Users },
    { id: "gallery", label: "Drowned God Tattoos", icon: ImageIcon },
    { id: "products", label: "Merchandise", icon: ShoppingBag },
];

export default function AdminDashboard() {
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState("overview");
    const [stats, setStats] = useState({ clients: 0, appointments: 0, products: 0, messages: 0 });
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!user || user.role !== "admin") {
            setLoading(false);
            return;
        }
        const fetchStats = async () => {
            try {
                const [clients, appts, products, msgs] = await Promise.all([
                    base44.entities.ClientProfile.list("-created_date", 50).catch(() => []),
                    base44.entities.Appointment.list("-created_date", 50).catch(() => []),
                    base44.entities.Product.list("name", 50).catch(() => []),
                    base44.entities.Message.list("-created_date", 50).catch(() => []),
                ]);
                setStats({
                    clients: clients?.length || 0,
                    appointments: appts?.length || 0,
                    products: products?.length || 0,
                    messages: msgs?.length || 0,
                });
            } catch (err) {
                // silent
            }
            setLoading(false);
        };
        fetchStats();
    }, [user]);

    if (!loading && (!user || user.role !== "admin")) {
        return (
            <div className="p-6 md:p-10 max-w-3xl mx-auto">
                <div className="flex flex-col items-center justify-center py-20 text-center">
                    <div className="p-4 rounded-full bg-muted/50 border border-border mb-4">
                        <Lock className="w-8 h-8 text-muted-foreground" />
                    </div>
                    <h1 className="font-heading text-2xl">Admin Access Required</h1>
                    <p className="text-sm text-muted-foreground mt-2 max-w-sm">
                        You need artist/admin privileges to access the studio dashboard. Contact the studio if you believe this is an error.
                    </p>
                </div>
            </div>
        );
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center h-full min-h-[400px]">
                <div className="w-8 h-8 border-2 border-accent/20 border-t-accent rounded-full animate-spin" />
            </div>
        );
    }

    const statCards = [
        { label: "Total Clients", value: stats.clients, icon: Users, color: "text-primary" },
        { label: "Appointments", value: stats.appointments, icon: Calendar, color: "text-accent" },
        { label: "Products", value: stats.products, icon: ShoppingBag, color: "text-primary" },
        { label: "Messages", value: stats.messages, icon: MessageSquare, color: "text-accent" },
    ];

    return (
        <div className="p-6 md:p-10 max-w-6xl mx-auto">
            <div className="mb-8 animate-fade-in">
                <div className="flex items-center gap-2 mb-2">
                    <div className="w-8 h-px bg-accent/50" />
                    <span className="text-xs tracking-[0.25em] uppercase text-accent/70">Admin</span>
                </div>
                <h1 className="font-heading text-3xl md:text-4xl font-medium tracking-tight">Artist Dashboard</h1>
                <p className="mt-2 text-muted-foreground text-sm md:text-base">Manage appointments, clients, gallery, and merchandise.</p>
            </div>

            <div className="flex gap-1 mb-8 border-b border-border overflow-x-auto scrollbar-thin">
                {tabs.map((tab) => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`flex items-center gap-2 px-4 py-3 text-sm font-medium whitespace-nowrap transition-all relative ${activeTab === tab.id ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                            }`}
                    >
                        <tab.icon className="w-4 h-4" />
                        {tab.label}
                        {activeTab === tab.id && <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-accent" />}
                    </button>
                ))}
            </div>

            <div className="animate-fade-in">
                {activeTab === "overview" && (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        {statCards.map((stat, i) => (
                            <div key={i} className="bg-card border border-border rounded-xl p-5">
                                <div className={`p-2.5 rounded-lg bg-muted/50 border border-border w-fit mb-3`}>
                                    <stat.icon className={`w-4 h-4 ${stat.color}`} />
                                </div>
                                <p className="font-heading text-3xl text-foreground">{stat.value}</p>
                                <p className="text-xs text-muted-foreground mt-1">{stat.label}</p>
                            </div>
                        ))}
                    </div>
                )}
                {activeTab === "availability" && <CreateAvailability />}
                {activeTab === "appointments" && <AdminAppointments />}
                {activeTab === "clients" && <AdminClients />}
                {activeTab === "gallery" && <UploadDrownedGod />}
                {activeTab === "products" && <AdminProducts />}
            </div>
        </div>
    );
}