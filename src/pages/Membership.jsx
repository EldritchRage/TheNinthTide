import React, { useState, useEffect } from "react";
import { dataService as base44 } from "@/services/dataService";
import { Button } from "@/components/ui/button";
import {
    Crown,
    Calendar,
    Gift,
    Lock,
    Sparkles,
    Check,
    Bell,
    Loader2,
} from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { useAuth } from "@/lib/AuthContext";
import { commerceService, redirectToCheckout } from "@/services/commerceService";
import { formatCalendarDate } from "@/lib/date";
import { Input } from "@/components/ui/input";

const benefitComparisons = [
    { member: "No deposit required", nonMember: "$100 deposit" },
    { member: "$80 minimum tattoo cost", nonMember: "$100 minimum tattoo cost" },
    { member: "$100 per hour sessions", nonMember: "$175 per hour sessions" },
    { member: "Monthly gift box", nonMember: "No monthly gift box" },
    { member: "Disclaimer information is easily duplicated and only requires an electronic signature before the tattoo procedure", nonMember: "Complete full disclaimer forms before every procedure" },
    { member: "Access to the artist schedule to request appointments", nonMember: "No access to in-app scheduling" },
    { member: "Exclusive announcements, including holiday deals and promotions", nonMember: "No exclusive content access" },
    { member: "Free touch-ups", nonMember: "$80 touch-ups" },
    { member: "Discounted original art for tattoos", nonMember: "Full-price original art for tattoos" },
    { member: "$50 birthday discount", nonMember: "No birthday discount" },
    { member: "Access to members-only Tattoo Parties once a month", nonMember: "No access to monthly Tattoo Parties" },
];

const tierLabels = {
    studio: "Studio Member",
    initiate: "Initiate",
    devotee: "Devotee",
    acolyte: "Acolyte",
    inner_circle: "Inner Circle",
};

const MEMBERSHIP_PRICE = 30;

export default function Membership() {
    const { user } = useAuth();
    const [loading, setLoading] = useState(true);
    const [membership, setMembership] = useState(null);
    const [announcements, setAnnouncements] = useState([]);
    const [checkoutLoading, setCheckoutLoading] = useState(false);
    const [checkoutError, setCheckoutError] = useState("");
    const [giftEmail, setGiftEmail] = useState("");

    useEffect(() => {
        const fetchData = async () => {
            try {
                const [memberships, notifs] = await Promise.all([
                    base44.entities.Membership.filter({ ownerId: user.uid }),
                    base44.entities.Notification.filter({ type: "membership" }, "-created_date", 5).catch(() => []),
                ]);
                setMembership(memberships?.[0] || null);
                setAnnouncements(notifs || []);
            } catch (err) {
                // silent
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, [user.uid]);

    if (loading) {
        return (
            <div className="flex items-center justify-center h-full min-h-[400px]">
                <div className="w-8 h-8 border-2 border-accent/20 border-t-accent rounded-full animate-spin" />
            </div>
        );
    }

    const isActive = membership && membership.status === "active";
    const tier = membership?.tier || "initiate";

    const startMembership = async () => {
        setCheckoutLoading(true);
        setCheckoutError("");
        try {
            redirectToCheckout(await commerceService.createMembershipCheckout());
        } catch (error) {
            setCheckoutError(error.message || "Unable to start membership checkout.");
            setCheckoutLoading(false);
        }
    };

    const manageBilling = async () => {
        setCheckoutLoading(true);
        setCheckoutError("");
        try {
            redirectToCheckout(await commerceService.createCustomerPortal());
        } catch (error) {
            setCheckoutError(error.message || "Unable to open billing settings.");
            setCheckoutLoading(false);
        }
    };

    const buyGiftMembership = async () => {
        setCheckoutLoading(true);
        setCheckoutError("");
        try {
            redirectToCheckout(await commerceService.createGiftMembershipCheckout(giftEmail));
        } catch (error) {
            setCheckoutError(error.message || "Unable to start gift membership checkout.");
            setCheckoutLoading(false);
        }
    };

    return (
        <div className="p-4 sm:p-6 md:p-10 max-w-5xl mx-auto">
            <PageHeader
                accent="Membership"
                title="Order of the 9th Tide"
                subtitle="Your connection to the inner circle of Drowned God Studio."
            />

            <div className="bg-gradient-to-br from-accent/5 via-card to-primary/5 border border-accent/20 rounded-2xl p-8 mb-6 relative overflow-hidden animate-fade-in">
                <div className="absolute top-0 right-0 w-64 h-64 bg-accent/5 rounded-full blur-[80px] pointer-events-none" />
                <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
                    <div>
                        <div className="flex items-center gap-3 mb-3">
                            <div className="p-3 rounded-full bg-accent/10 border border-accent/20">
                                <Crown className="w-6 h-6 text-accent" />
                            </div>
                            <div>
                                <p className="text-xs uppercase tracking-[0.2em] text-accent/70">Current Status</p>
                                <h2 className="font-heading text-3xl text-foreground">
                                    {isActive ? tierLabels[tier] : "No Active Membership"}
                                </h2>
                            </div>
                        </div>
                        {isActive ? (
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <Calendar className="w-4 h-4" />
                                Renews {formatCalendarDate(membership.renewal_date, { month: "long", day: "numeric", year: "numeric" }) || "—"}
                                <span className="ml-2 px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-medium">Active</span>
                            </div>
                        ) : (
                            <p className="text-sm text-muted-foreground max-w-md">
                                Membership is ${MEMBERSHIP_PRICE} per month and unlocks exclusive benefits, priority booking, monthly rewards, and future access to collectible trading cards.
                            </p>
                        )}
                    </div>
                    {!isActive ? (
                        <div className="md:text-right">
                            <p className="font-heading text-3xl text-foreground">${MEMBERSHIP_PRICE}</p>
                            <p className="text-xs uppercase tracking-wider text-muted-foreground mb-3">per month</p>
                            <Button className="gap-2" onClick={startMembership} disabled={checkoutLoading}>
                                {checkoutLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Crown className="w-4 h-4" />} Join Membership
                            </Button>
                        </div>
                    ) : membership.source === "studio_gift" || membership.source === "purchased_gift" ? (
                        <div className="text-sm text-muted-foreground md:text-right"><Gift className="w-5 h-5 text-accent md:ml-auto mb-1" />Gift membership</div>
                    ) : (
                        <Button variant="outline" onClick={manageBilling} disabled={checkoutLoading}>
                            {checkoutLoading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                            Manage Billing
                        </Button>
                    )}
                </div>
                {checkoutError && <p className="relative z-10 mt-4 text-sm text-destructive">{checkoutError}</p>}
            </div>

            <div className="bg-card border border-border rounded-xl p-6 mb-6">
                <h3 className="font-heading text-xl flex items-center gap-2"><Gift className="w-5 h-5 text-accent" /> Buy Someone a Membership</h3>
                <p className="text-sm text-muted-foreground mt-1">The recipient must already have a client account. You’ll manage the recurring gift from your Stripe billing portal.</p>
                <div className="flex flex-col sm:flex-row gap-2 mt-4">
                    <Input type="email" value={giftEmail} onChange={(event) => setGiftEmail(event.target.value)} placeholder="Recipient's account email" />
                    <Button onClick={buyGiftMembership} disabled={checkoutLoading || !giftEmail.trim()} className="gap-2"><Gift className="w-4 h-4" /> Purchase Gift</Button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-card border border-border rounded-xl p-3 sm:p-6 lg:col-span-2">
                    <h3 className="font-heading text-xl mb-4 flex items-center gap-2">
                        <Sparkles className="w-5 h-5 text-accent" />
                        Your Benefits
                    </h3>
                    <div className="overflow-hidden rounded-xl border border-border">
                        <div className="grid grid-cols-2 bg-muted/60 border-b border-border">
                            <div className="min-w-0 p-2 sm:p-4 border-r border-border break-words">
                                <p className="font-heading text-lg text-primary">Members</p>
                                <p className="text-xs text-muted-foreground">Order of the 9th Tide</p>
                            </div>
                            <div className="min-w-0 p-2 sm:p-4 break-words">
                                <p className="font-heading text-lg text-foreground">Non-Members</p>
                                <p className="text-xs text-muted-foreground">Standard studio access</p>
                            </div>
                        </div>
                        {benefitComparisons.map((benefit, index) => (
                            <div key={benefit.member} className={`grid grid-cols-2 ${index < benefitComparisons.length - 1 ? "border-b border-border" : ""}`}>
                                <div className="min-w-0 p-2 sm:p-4 border-r border-border flex flex-col sm:flex-row items-start gap-1 sm:gap-3 bg-primary/[0.03]">
                                    <div className="mt-0.5 p-1 rounded-full bg-primary/10 shrink-0">
                                        <Check className="w-3 h-3 text-primary" />
                                    </div>
                                    <span className="min-w-0 max-w-full break-words [overflow-wrap:anywhere] text-sm leading-relaxed text-foreground/90">{benefit.member}</span>
                                </div>
                                <div className="min-w-0 p-2 sm:p-4 flex items-start">
                                    <span className="min-w-0 max-w-full break-words [overflow-wrap:anywhere] text-sm leading-relaxed text-muted-foreground">{benefit.nonMember}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="bg-card border border-border rounded-xl p-6">
                    <h3 className="font-heading text-xl mb-4 flex items-center gap-2">
                        <Gift className="w-5 h-5 text-primary" />
                        Monthly Rewards
                    </h3>
                    <div className="flex flex-col items-center justify-center py-8 text-center">
                        <div className="p-4 rounded-full bg-muted/50 border border-border mb-4">
                            <Gift className="w-8 h-8 text-muted-foreground" />
                        </div>
                        <p className="text-sm text-muted-foreground max-w-xs">
                            Monthly rewards drop for active members. Check back each month for exclusive content and offerings.
                        </p>
                    </div>
                </div>

                <div className="bg-card border border-border rounded-xl p-6">
                    <h3 className="font-heading text-xl mb-4 flex items-center gap-2">
                        <Bell className="w-5 h-5 text-accent" />
                        Exclusive Announcements
                    </h3>
                    {announcements.length > 0 ? (
                        <div className="space-y-3">
                            {announcements.map((notif) => (
                                <div key={notif.id} className="border-l-2 border-accent/30 pl-3">
                                    <p className="text-sm font-medium text-foreground">{notif.title}</p>
                                    <p className="text-xs text-muted-foreground mt-0.5">{notif.body}</p>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-sm text-muted-foreground py-4">No exclusive announcements at this time.</p>
                    )}
                </div>

                <div className="bg-card border border-border rounded-xl p-6 relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-48 h-48 bg-primary/5 rounded-full blur-[60px] pointer-events-none" />
                    <div className="relative z-10">
                        <h3 className="font-heading text-xl mb-4 flex items-center gap-2">
                            <Lock className="w-5 h-5 text-primary" />
                            Exclusive Content
                        </h3>
                        <div className="flex flex-col items-center justify-center py-8 text-center">
                            <div className="p-4 rounded-full bg-primary/5 border border-primary/20 mb-4">
                                <Lock className="w-8 h-8 text-primary" />
                            </div>
                            <p className="font-heading text-lg text-foreground">Coming Soon</p>
                            <p className="text-sm text-muted-foreground max-w-xs mt-1">
                                Exclusive member-only content, behind-the-scenes footage, and early access to future drops.
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
