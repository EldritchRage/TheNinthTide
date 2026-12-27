import React, { useState, useEffect } from "react";
import { dataService as base44 } from "@/services/dataService";
import { Button } from "@/components/ui/button";
import { ShoppingBag, Package, Sparkles, Minus, Plus, Loader2, X } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import EmptyState from "@/components/EmptyState";
import { commerceService, redirectToCheckout } from "@/services/commerceService";

const categories = [
    { id: "all", label: "All" },
    { id: "shirts", label: "Shirts" },
    { id: "prints", label: "Prints" },
    { id: "canvas", label: "Canvas" },
    { id: "stickers", label: "Stickers" },
    { id: "trading_cards", label: "Trading Cards" },
];

export default function Merch() {
    const [loading, setLoading] = useState(true);
    const [products, setProducts] = useState([]);
    const [activeCategory, setActiveCategory] = useState("all");
    const [cart, setCart] = useState([]);
    const [checkingOut, setCheckingOut] = useState(false);
    const [checkoutError, setCheckoutError] = useState("");

    useEffect(() => {
        try {
            setCart(JSON.parse(localStorage.getItem("ninth-tide-cart") || "[]"));
        } catch {
            setCart([]);
        }
    }, []);

    useEffect(() => {
        localStorage.setItem("ninth-tide-cart", JSON.stringify(cart));
    }, [cart]);

    useEffect(() => {
        const fetchProducts = async () => {
            try {
                const data = await base44.entities.Product.list("name", 50).catch(() => []);
                setProducts(data || []);
            } catch (err) {
                // silent
            } finally {
                setLoading(false);
            }
        };
        fetchProducts();
    }, []);

    const filtered = activeCategory === "all"
        ? products
        : products.filter((p) => p.category === activeCategory);

    const addToCart = (product) => {
        setCart((current) => {
            const existing = current.find((item) => item.productId === product.id);
            return existing
                ? current.map((item) => item.productId === product.id ? { ...item, quantity: Math.min(20, item.quantity + 1) } : item)
                : [...current, { productId: product.id, name: product.name, price: product.price, imageUrl: product.image_url || "", quantity: 1 }];
        });
    };

    const changeQuantity = (productId, change) => {
        setCart((current) => current
            .map((item) => item.productId === productId ? { ...item, quantity: item.quantity + change } : item)
            .filter((item) => item.quantity > 0));
    };

    const checkout = async () => {
        setCheckingOut(true);
        setCheckoutError("");
        try {
            redirectToCheckout(await commerceService.createMerchCheckout(cart.map(({ productId, quantity }) => ({ productId, quantity }))));
        } catch (error) {
            setCheckoutError(error.message || "Unable to start checkout.");
            setCheckingOut(false);
        }
    };

    const cartTotal = cart.reduce((total, item) => total + Number(item.price) * item.quantity, 0);

    if (loading) {
        return (
            <div className="flex items-center justify-center h-full min-h-[400px]">
                <div className="w-8 h-8 border-2 border-accent/20 border-t-accent rounded-full animate-spin" />
            </div>
        );
    }

    return (
        <div className="p-6 md:p-10 max-w-7xl mx-auto">
            <PageHeader
                accent="Store"
                title="Merchandise"
                subtitle="Wear the mark. Carry the art."
            />

            {cart.length > 0 && (
                <div className="bg-card border border-accent/20 rounded-xl p-5 mb-8">
                    <div className="flex items-center justify-between mb-4">
                        <div>
                            <p className="text-xs uppercase tracking-[0.18em] text-accent/70">Your cart</p>
                            <h2 className="font-heading text-xl">{cart.reduce((sum, item) => sum + item.quantity, 0)} item{cart.reduce((sum, item) => sum + item.quantity, 0) === 1 ? "" : "s"}</h2>
                        </div>
                        <button type="button" onClick={() => setCart([])} className="text-xs text-muted-foreground hover:text-destructive">Clear cart</button>
                    </div>
                    <div className="space-y-3">
                        {cart.map((item) => (
                            <div key={item.productId} className="flex items-center gap-3">
                                <div className="w-11 h-11 rounded-lg bg-muted overflow-hidden shrink-0">
                                    {item.imageUrl ? <img src={item.imageUrl} alt="" className="w-full h-full object-cover" /> : <Package className="w-5 h-5 m-3 text-muted-foreground" />}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-medium truncate">{item.name}</p>
                                    <p className="text-xs text-muted-foreground">${Number(item.price).toFixed(2)} each</p>
                                </div>
                                <div className="flex items-center border border-border rounded-lg">
                                    <button type="button" onClick={() => changeQuantity(item.productId, -1)} className="p-2"><Minus className="w-3 h-3" /></button>
                                    <span className="w-7 text-center text-sm">{item.quantity}</span>
                                    <button type="button" onClick={() => changeQuantity(item.productId, 1)} className="p-2"><Plus className="w-3 h-3" /></button>
                                </div>
                                <button type="button" onClick={() => setCart((current) => current.filter((entry) => entry.productId !== item.productId))} className="p-2 text-muted-foreground hover:text-destructive"><X className="w-4 h-4" /></button>
                            </div>
                        ))}
                    </div>
                    <div className="flex items-center justify-between mt-5 pt-4 border-t border-border">
                        <div>
                            <p className="text-xs text-muted-foreground">Subtotal</p>
                            <p className="font-heading text-2xl">${cartTotal.toFixed(2)}</p>
                        </div>
                        <Button onClick={checkout} disabled={checkingOut} className="gap-2">
                            {checkingOut && <Loader2 className="w-4 h-4 animate-spin" />}
                            Secure Checkout
                        </Button>
                    </div>
                    {checkoutError && <p className="text-sm text-destructive mt-3">{checkoutError}</p>}
                </div>
            )}

            <div className="flex gap-2 mb-8 overflow-x-auto scrollbar-thin pb-1">
                {categories.map((cat) => (
                    <button
                        key={cat.id}
                        onClick={() => setActiveCategory(cat.id)}
                        className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all ${activeCategory === cat.id
                                ? "bg-primary text-primary-foreground"
                                : "bg-muted/50 text-muted-foreground hover:text-foreground border border-border"
                            }`}
                    >
                        {cat.label}
                    </button>
                ))}
            </div>

            {filtered.length > 0 ? (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
                    {filtered.map((product) => (
                        <div
                            key={product.id}
                            className="bg-card border border-border rounded-xl overflow-hidden group hover:border-accent/30 transition-all duration-300 animate-fade-in"
                        >
                            <div className="aspect-square bg-muted relative overflow-hidden">
                                {product.image_url ? (
                                    <img
                                        src={product.image_url}
                                        alt={product.name}
                                        loading="lazy"
                                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                                    />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center">
                                        <Package className="w-10 h-10 text-muted-foreground/30" />
                                    </div>
                                )}
                                {!product.in_stock && (
                                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                                        <span className="text-xs uppercase tracking-wider text-white/80">Sold Out</span>
                                    </div>
                                )}
                            </div>
                            <div className="p-4">
                                <p className="text-[10px] uppercase tracking-wider text-accent/60 mb-1">
                                    {categories.find((c) => c.id === product.category)?.label || product.category}
                                </p>
                                <h3 className="font-heading text-lg text-foreground leading-tight">{product.name}</h3>
                                {product.description && (
                                    <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{product.description}</p>
                                )}
                                <div className="flex items-center justify-between mt-3">
                                    <span className="font-heading text-xl text-foreground">
                                        ${typeof product.price === "number" ? product.price.toFixed(2) : product.price}
                                    </span>
                                    <Button size="sm" variant="outline" disabled={!product.in_stock} onClick={() => addToCart(product)}>
                                        {product.in_stock ? "Add to Cart" : "Sold Out"}
                                    </Button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <EmptyState
                    icon={ShoppingBag}
                    title="No products available"
                    description="New merchandise is on the way. Check back soon for shirts, prints, canvas works, and more."
                />
            )}

            <div className="mt-12">
                <div className="bg-gradient-to-br from-accent/5 via-card to-primary/5 border border-accent/20 rounded-2xl p-8 md:p-12 text-center relative overflow-hidden">
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-96 h-96 bg-accent/5 rounded-full blur-[100px] pointer-events-none" />
                    <div className="relative z-10">
                        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-accent/10 border border-accent/20 mb-5">
                            <Sparkles className="w-8 h-8 text-accent" />
                        </div>
                        <h2 className="font-heading text-3xl md:text-4xl text-foreground">Trading Cards</h2>
                        <p className="text-xs tracking-[0.3em] uppercase text-accent/60 mt-2">Coming Soon</p>
                        <p className="text-sm text-muted-foreground mt-4 max-w-lg mx-auto leading-relaxed">
                            Tattoos completed by the studio will eventually become collectible trading cards,
                            released in seasonal collections. Subscribers will receive booster packs monthly —
                            and if a tattoo you received becomes part of a future collection, that card will
                            automatically be included in your next subscription box.
                        </p>
                        <div className="flex flex-wrap justify-center gap-3 mt-6">
                            {["Seasonal Collections", "Monthly Booster Packs", "Auto-Included Cards", "Rare & Legendary Tiers"].map((tag) => (
                                <span key={tag} className="px-3 py-1.5 rounded-full bg-muted/50 border border-border text-xs text-muted-foreground">
                                    {tag}
                                </span>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
