import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock3, CreditCard, Loader2, PackageCheck, RefreshCw, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dataService } from "@/services/dataService";
import { commerceService } from "@/services/commerceService";
import { retainedAmount, paymentSummary, isSettledPayment } from "@/lib/payments";
import { fulfillOrder } from "@/services/orderService";

const money = (cents) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format((Number(cents) || 0) / 100);
const timestamp = (value) => value?.toDate?.()?.toLocaleString() || "Pending";

export default function AdminCommerce() {
    const [orders, setOrders] = useState([]);
    const [memberships, setMemberships] = useState([]);
    const [loading, setLoading] = useState(true);
    const [syncing, setSyncing] = useState(false);
    const [message, setMessage] = useState("");

    const load = useCallback(async () => {
        setLoading(true);
        const [orderRecords, membershipRecords] = await Promise.all([
            dataService.entities.Order.list("-createdAt", 100).catch(() => []),
            dataService.entities.Membership.list("-updatedAt", 100).catch(() => []),
        ]);
        setOrders(orderRecords);
        setMemberships(membershipRecords);
        setLoading(false);
    }, []);

    useEffect(() => { load(); }, [load]);

    const syncCatalog = async () => {
        setSyncing(true);
        setMessage("");
        try {
            const result = await commerceService.syncCatalog();
            setMessage(`Stripe synchronized: ${result.products.length} product${result.products.length === 1 ? "" : "s"} and the $30 membership.`);
        } catch (error) {
            setMessage(error.message || "Stripe synchronization failed.");
        } finally {
            setSyncing(false);
        }
    };

    const fulfill = async (order) => {
        try {
            await fulfillOrder(order.id);
            await load();
        } catch (error) {
            setMessage(error.message || "Unable to fulfill this order.");
        }
    };

    if (loading) return <div className="h-40 flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-accent" /></div>;

    const paidTotal = orders.reduce((sum, order) => sum + retainedAmount(order), 0);
    const canFulfill = (order) => ["paid", "partially_refunded"].includes(order.status) && order.fulfillmentStatus !== "fulfilled";
    const activeMembers = memberships.filter((membership) => membership.status === "active").length;

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
                <div><h2 className="font-heading text-2xl">Commerce Control Center</h2><p className="text-sm text-muted-foreground">Stripe-backed orders, subscriptions, and catalog IDs.</p></div>
                <Button onClick={syncCatalog} disabled={syncing} className="gap-2">
                    {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />} Sync Everything to Stripe
                </Button>
            </div>
            {message && <p className="text-sm p-3 rounded-lg bg-muted border border-border">{message}</p>}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <div className="bg-card border border-border rounded-xl p-4"><CreditCard className="w-4 h-4 text-accent mb-2" /><p className="font-heading text-2xl">{money(paidTotal)}</p><p className="text-xs text-muted-foreground">Paid order volume</p></div>
                <div className="bg-card border border-border rounded-xl p-4"><Users className="w-4 h-4 text-primary mb-2" /><p className="font-heading text-2xl">{activeMembers}</p><p className="text-xs text-muted-foreground">Active members</p></div>
                <div className="bg-card border border-border rounded-xl p-4 col-span-2 md:col-span-1"><Clock3 className="w-4 h-4 text-accent mb-2" /><p className="font-heading text-2xl">{orders.filter(canFulfill).length}</p><p className="text-xs text-muted-foreground">Awaiting fulfillment</p></div>
            </div>
            <section>
                <h3 className="font-heading text-xl mb-3">Recent Orders</h3>
                {!orders.length ? <p className="text-sm text-muted-foreground bg-card border border-border rounded-xl p-5">No checkout orders yet.</p> : (
                    <div className="space-y-3">{orders.map((order) => (
                        <article key={order.id} className="bg-card border border-border rounded-xl p-4">
                            <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2"><p className="font-medium truncate">{order.customerEmail || "Customer"}</p><span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-muted">{order.status}</span></div>
                                    <p className="text-xs text-muted-foreground mt-1">{timestamp(order.createdAt)} · {order.items?.map((item) => `${item.quantity}× ${item.name}`).join(", ")}</p>
                                    {order.stripePaymentIntentId && <p className="text-[11px] font-mono text-muted-foreground mt-2 break-all">Payment: {order.stripePaymentIntentId}</p>}
                                </div>
                                <div className="sm:text-right">
                                    <p className="font-heading text-xl">{money(order.amountTotal || order.subtotal)}</p>
                                    {isSettledPayment(order) && <p className="text-xs text-muted-foreground mt-1">{paymentSummary(order)}</p>}
                                    {canFulfill(order) && <Button size="sm" variant="outline" onClick={() => fulfill(order)} className="gap-2 mt-2"><PackageCheck className="w-4 h-4" /> Mark Fulfilled</Button>}
                                    {(order.status === "fulfilled" || order.fulfillmentStatus === "fulfilled") && <span className="inline-flex items-center gap-1 text-xs text-primary mt-2"><CheckCircle2 className="w-3.5 h-3.5" /> Fulfilled</span>}
                                </div>
                            </div>
                        </article>
                    ))}</div>
                )}
            </section>
            <section>
                <h3 className="font-heading text-xl mb-3">Memberships</h3>
                {!memberships.length ? <p className="text-sm text-muted-foreground bg-card border border-border rounded-xl p-5">No subscriptions yet.</p> : (
                    <div className="grid md:grid-cols-2 gap-3">{memberships.map((membership) => (
                        <article key={membership.id} className="bg-card border border-border rounded-xl p-4">
                            <div className="flex items-center justify-between gap-3"><div><p className="font-medium">{membership.status === "active" ? "Active member" : membership.status}</p><p className="text-xs text-muted-foreground">UID: {membership.ownerId}</p></div><span className="text-xs px-2.5 py-1 rounded-full bg-muted">{membership.status}</span></div>
                            {membership.stripeSubscriptionId && <p className="text-[11px] font-mono text-muted-foreground mt-3 break-all">Subscription: {membership.stripeSubscriptionId}</p>}
                        </article>
                    ))}</div>
                )}
            </section>
        </div>
    );
}
