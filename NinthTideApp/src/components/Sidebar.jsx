import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
    LayoutDashboard,
    Calendar,
    Images,
    Crown,
    ShoppingBag,
    MessageSquare,
    User,
    Settings,
    Shield,
    LogOut,
    X,
} from "lucide-react";
import StudioLogo from "./StudioLogo";
import { base44 } from "@/api/base44Client";

const navItems = [
    { to: "/", label: "Dashboard", icon: LayoutDashboard },
    { to: "/appointments", label: "Appointments", icon: Calendar },
    { to: "/galleries", label: "Client Galleries", icon: Images },
    { to: "/membership", label: "Membership", icon: Crown },
    { to: "/merch", label: "Merch", icon: ShoppingBag },
    { to: "/messages", label: "Messages", icon: MessageSquare },
    { to: "/profile", label: "Profile", icon: User },
    { to: "/settings", label: "Settings", icon: Settings },
];

export default function Sidebar({ open, onClose }) {
    const navigate = useNavigate();

    const handleLogout = async () => {
        await base44.auth.logout();
        window.location.href = "/login";
    };

    return (
        <>
            {open && (
                <div
                    className="fixed inset-0 bg-black/60 z-40 lg:hidden backdrop-blur-sm"
                    onClick={onClose}
                />
            )}

            <aside
                className={`fixed lg:static inset-y-0 left-0 z-50 w-72 bg-sidebar border-r border-sidebar-border flex flex-col transition-transform duration-300 ease-out ${open ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
                    }`}
            >
                <div className="flex items-center justify-between px-6 py-6 border-b border-sidebar-border">
                    <StudioLogo />
                    <button
                        onClick={onClose}
                        className="lg:hidden text-muted-foreground hover:text-foreground transition-colors"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <nav className="flex-1 px-3 py-6 space-y-0.5 overflow-y-auto scrollbar-thin">
                    {navItems.map((item) => (
                        <NavLink
                            key={item.to}
                            to={item.to}
                            end={item.to === "/"}
                            onClick={onClose}
                            className={({ isActive }) =>
                                `flex items-center gap-3 px-4 py-3 rounded-lg text-sm transition-all duration-200 group relative ${isActive
                                    ? "bg-primary/10 text-primary"
                                    : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                                }`
                            }
                        >
                            {({ isActive }) => (
                                <>
                                    {isActive && (
                                        <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-6 bg-primary rounded-r-full" />
                                    )}
                                    <item.icon className="w-[18px] h-[18px] shrink-0" />
                                    <span className="font-medium tracking-wide">{item.label}</span>
                                </>
                            )}
                        </NavLink>
                    ))}
                </nav>

                <div className="px-3 py-4 border-t border-sidebar-border space-y-0.5">
                    <NavLink
                        to="/admin"
                        onClick={onClose}
                        className={({ isActive }) =>
                            `flex items-center gap-3 px-4 py-3 rounded-lg text-sm transition-all ${isActive
                                ? "bg-accent/10 text-accent"
                                : "text-sidebar-foreground hover:bg-sidebar-accent"
                            }`
                        }
                    >
                        <Shield className="w-[18px] h-[18px] shrink-0" />
                        <span className="font-medium tracking-wide">Artist Dashboard</span>
                    </NavLink>
                    <button
                        onClick={handleLogout}
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm text-muted-foreground hover:text-destructive hover:bg-destructive/5 transition-all"
                    >
                        <LogOut className="w-[18px] h-[18px] shrink-0" />
                        <span className="font-medium tracking-wide">Sign Out</span>
                    </button>
                </div>
            </aside>
        </>
    );
}