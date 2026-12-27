import React, { useEffect, useState } from "react";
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
    PartyPopper,
} from "lucide-react";
import StudioLogo from "./StudioLogo";
import StudioAlertLink from "./StudioAlertLink";
import { useAuth } from "@/lib/AuthContext";
import { subscribeToClientThread, subscribeToStudioInbox } from "@/services/messagingService";

const navItems = [
    { to: "/", label: "Dashboard", icon: LayoutDashboard },
    { to: "/appointments", label: "Appointments", icon: Calendar },
    { to: "/galleries", label: "Client Galleries", icon: Images },
    { to: "/membership", label: "Membership", icon: Crown },
    { to: "/tattoo-party", label: "Tattoo Party", icon: PartyPopper },
    { to: "/merch", label: "Merch", icon: ShoppingBag },
    { to: "/messages", label: "Messages", icon: MessageSquare },
    { to: "/profile", label: "Profile", icon: User },
    { to: "/settings", label: "Settings", icon: Settings },
];

export default function Sidebar({ open, onClose }) {
    const navigate = useNavigate();
    const { logout, role, user } = useAuth();
    const [unreadMessages, setUnreadMessages] = useState(0);

    useEffect(() => {
        if (!user?.uid) return undefined;
        const isStaff = role === "admin" || role === "artist";
        const onMessages = (messages) => setUnreadMessages(messages.filter((message) =>
            isStaff
                ? message.direction === "inbound" && !message.readByStudio
                : message.direction === "outbound" && !message.readByClient
        ).length);
        return isStaff
            ? subscribeToStudioInbox(onMessages, () => setUnreadMessages(0))
            : subscribeToClientThread(user.uid, onMessages, () => setUnreadMessages(0));
    }, [role, user?.uid]);

    const handleLogout = async () => {
        await logout();
        navigate("/login", { replace: true });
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
                        aria-label="Close navigation"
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
                                    {item.to === "/messages" && unreadMessages > 0 && (
                                        <span className="ml-auto min-w-5 h-5 px-1.5 rounded-full bg-accent text-accent-foreground text-[10px] flex items-center justify-center">
                                            {unreadMessages > 99 ? "99+" : unreadMessages}
                                        </span>
                                    )}
                                </>
                            )}
                        </NavLink>
                    ))}
                </nav>

                <div className="px-3 py-4 border-t border-sidebar-border space-y-0.5">
                    {role === "admin" && <StudioAlertLink user={user} onClose={onClose} />}
                    {(role === "admin" || role === "artist") && <NavLink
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
                    </NavLink>}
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
