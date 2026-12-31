import React, { useState, useEffect } from "react";
import { useAuth } from "@/lib/AuthContext";
import { dataService as base44 } from "@/services/dataService";
import {
    Shield,
    Users,
    Calendar,
    ShoppingBag,
    MessageSquare,
    Image as ImageIcon,
    Lock,
    CreditCard,
    PartyPopper,
    BrainCircuit,
} from "lucide-react";
import CreateAvailability from "./admin/CreateAvailability";
import AdminAppointments from "./admin/AdminAppointments";
import AdminClients from "./admin/AdminClients";
import UploadDrownedGod from "./admin/UploadDrownedGod";
import AdminProducts from "./admin/AdminProducts";
import AdminCommerce from "./admin/AdminCommerce";
import AdminParty from "./admin/AdminParty";
import StudioWorkflow from "./StudioWorkflow";
import ScheduleCalendar from "@/components/ScheduleCalendar";
import { useNavigate, useSearchParams } from "react-router-dom";
import StudioIntelligence from "./admin/StudioIntelligence";

const tabs = [
    { id: "overview", label: "Overview", icon: Shield },
    { id: "schedule", label: "Schedule", icon: Calendar },
    { id: "availability", label: "Create Availability", icon: Calendar },
    { id: "appointments", label: "Appointments", icon: Calendar },
    { id: "clients", label: "Clients", icon: Users },
    { id: "gallery", label: "Drowned God Tattoos", icon: ImageIcon },
    { id: "products", label: "Merchandise", icon: ShoppingBag },
    { id: "commerce", label: "Commerce", icon: CreditCard },
    { id: "party", label: "Tattoo Party", icon: PartyPopper },
    { id: "intelligence", label: "Studio Intelligence", icon: BrainCircuit },
];

export default function AdminDashboard() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const activeTab = params.get("tab") || "overview";
    const setActiveTab = (tab) => setParams({ tab });
    const [studioTab, setStudioTab] = useState("workflow");
    const [stats, setStats] = useState({ clients: 0, appointments: 0, products: 0, messages: 0 });
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!user || !["admin", "artist"].includes(user.role)) {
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
                    messages: msgs?.filter((message) => message.direction === "inbound" && !message.readByStudio).length || 0,
                });
            } catch (err) {
                // silent
            }
            setLoading(false);
        };
        fetchStats();
    }, [user]);

    if (!loading && (!user || !["admin", "artist"].includes(user.role))) {
        return (
            <div className="p-6 md:p-10 max-w-3xl mx-auto">
                <div className="flex flex-col items-center justify-center py-20 text-center">
                    <div className="p-4 rounded-full bg-muted/50 border border-border mb-4">
                        <Lock className="w-8 h-8 text-muted-foreground" />
                    </div>
                    <h1 className="font-heading text-2xl">Studio Access Required</h1>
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
        { label: "Total Clients", value: stats.clients, icon: Users, color: "text-primary", onClick: () => setActiveTab("clients") },
        { label: "Appointments", value: stats.appointments, icon: Calendar, color: "text-accent", onClick: () => setActiveTab("appointments") },
        { label: "Products", value: stats.products, icon: ShoppingBag, color: "text-primary", onClick: () => setActiveTab("products") },
        { label: "Unread Messages", value: stats.messages, icon: MessageSquare, color: "text-accent", onClick: () => navigate("/messages") },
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
                {tabs.filter((tab) => user.role === "admin" || !["clients", "commerce"].includes(tab.id)).map((tab) => (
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
                            <button key={i} type="button" onClick={stat.onClick} aria-label={`Open ${stat.label}`} className="bg-card border border-border rounded-xl p-5 text-left transition-all hover:border-accent/40 hover:bg-accent/5 cursor-pointer">
                                <div className={`p-2.5 rounded-lg bg-muted/50 border border-border w-fit mb-3`}>
                                    <stat.icon className={`w-4 h-4 ${stat.color}`} />
                                </div>
                                <p className="font-heading text-3xl text-foreground">{stat.value}</p>
                                <p className="text-xs text-muted-foreground mt-1">{stat.label}</p>
                            </button>
                        ))}
                    </div>
                )}
                {activeTab === "schedule" && <ScheduleCalendar />}
                {activeTab === "availability" && <CreateAvailability />}
                {activeTab === "appointments" && <AdminAppointments />}
                {user.role === "admin" && activeTab === "clients" && <AdminClients />}
                {activeTab === "gallery" && <UploadDrownedGod />}
                {activeTab === "products" && <AdminProducts />}
                {user.role === "admin" && activeTab === "commerce" && <AdminCommerce />}
                {activeTab === "party" && <AdminParty />}
                {activeTab === "intelligence" && <><div className="flex flex-wrap gap-2 mb-5">{user.role === "admin" && <button className="border rounded-lg p-3" aria-pressed={studioTab === "workflow"} onClick={() => setStudioTab("workflow")}>Studio Workflow</button>}<button className="border rounded-lg p-3" aria-pressed={studioTab === "intelligence"} onClick={() => setStudioTab("intelligence")}>Studio Intelligence</button></div>{user.role === "admin" && studioTab === "workflow" ? <StudioWorkflow /> : <StudioIntelligence />}</>}
            </div>
        </div>
    );
}
