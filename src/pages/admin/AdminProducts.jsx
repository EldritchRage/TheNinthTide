import React, { useState, useEffect } from "react";
import { dataService as base44 } from "@/services/dataService";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Trash2, Loader2, Package, X } from "lucide-react";
import ImageUploader from "@/components/ImageUploader";
import EmptyState from "@/components/EmptyState";
import { commerceService } from "@/services/commerceService";

const categories = [
    { value: "shirts", label: "Shirts" },
    { value: "prints", label: "Prints" },
    { value: "canvas", label: "Canvas" },
    { value: "stickers", label: "Stickers" },
    { value: "trading_cards", label: "Trading Cards" },
];

export default function AdminProducts() {
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [saving, setSaving] = useState(false);
    const [syncingId, setSyncingId] = useState("");
    const [error, setError] = useState("");
    const [form, setForm] = useState({
        name: "",
        category: "shirts",
        price: 0,
        description: "",
        image_url: "",
        in_stock: true,
    });

    const fetchProducts = async () => {
        setLoading(true);
        try {
            const data = await base44.entities.Product.list("name", 50).catch(() => []);
            setProducts(data || []);
        } catch (err) {
            // silent
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchProducts();
    }, []);

    const update = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

    const handleAdd = async () => {
        if (!form.name || !form.price) return;
        setSaving(true);
        try {
            const product = await base44.entities.Product.create(form);
            await commerceService.syncProduct(product.id);
            setForm({ name: "", category: "shirts", price: 0, description: "", image_url: "", in_stock: true });
            setShowForm(false);
            fetchProducts();
        } catch (err) {
            setError(err.message || "Unable to add and synchronize the product.");
        } finally {
            setSaving(false);
        }
    };

    const syncProduct = async (product) => {
        setSyncingId(product.id);
        setError("");
        try {
            await commerceService.syncProduct(product.id);
            await fetchProducts();
        } catch (err) {
            setError(err.message || "Unable to synchronize this product.");
        } finally {
            setSyncingId("");
        }
    };

    const handleDelete = async (product) => {
        await base44.entities.Product.delete(product.id);
        fetchProducts();
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-32">
                <Loader2 className="w-6 h-6 text-accent animate-spin" />
            </div>
        );
    }

    return (
        <div>
            <div className="flex justify-end mb-4">
                <Button onClick={() => setShowForm(!showForm)} className="gap-2">
                    {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                    {showForm ? "Cancel" : "Add Product"}
                </Button>
            </div>

            {showForm && (
                <div className="bg-card border border-border rounded-xl p-6 mb-6 space-y-4 animate-fade-in">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <Label className="text-xs uppercase tracking-wider text-muted-foreground">Name</Label>
                            <Input value={form.name} onChange={(e) => update("name", e.target.value)} className="h-10" placeholder="Product name" />
                        </div>
                        <div className="space-y-1.5">
                            <Label className="text-xs uppercase tracking-wider text-muted-foreground">Price</Label>
                            <Input type="number" min="0" step="0.01" value={form.price} onChange={(e) => update("price", parseFloat(e.target.value) || 0)} className="h-10" />
                        </div>
                    </div>
                    <div className="space-y-1.5">
                        <Label className="text-xs uppercase tracking-wider text-muted-foreground">Category</Label>
                        <div className="flex flex-wrap gap-2">
                            {categories.map((cat) => (
                                <button
                                    key={cat.value}
                                    type="button"
                                    onClick={() => update("category", cat.value)}
                                    className={`px-3 py-1.5 rounded-lg border text-sm font-medium transition-all ${form.category === cat.value ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"
                                        }`}
                                >
                                    {cat.label}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="space-y-1.5">
                        <Label className="text-xs uppercase tracking-wider text-muted-foreground">Description</Label>
                        <Textarea value={form.description} onChange={(e) => update("description", e.target.value)} placeholder="Product description" className="min-h-[60px]" />
                    </div>
                    <div className="space-y-2">
                        <Label className="text-xs uppercase tracking-wider text-muted-foreground">Product Image</Label>
                        {form.image_url ? (
                            <div className="relative w-32 h-32">
                                <img src={form.image_url} alt="Product" className="w-full h-full object-cover rounded-lg border border-border" />
                                <button onClick={() => update("image_url", "")} className="absolute top-1 right-1 p-1 rounded-full bg-black/60 text-white">
                                    <X className="w-3 h-3" />
                                </button>
                            </div>
                        ) : (
                            <ImageUploader onUpload={(url) => update("image_url", url)} label="Upload product image" variant="grid" className="w-32 h-32" />
                        )}
                    </div>
                    <Button onClick={handleAdd} disabled={!form.name || !form.price || saving} className="gap-2">
                        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                        Add Product
                    </Button>
                </div>
            )}
            {error && <p className="text-sm text-destructive mb-4">{error}</p>}

            {products.length > 0 ? (
                <div className="space-y-2">
                    {products.map((product) => (
                        <div key={product.id} className="bg-card border border-border rounded-xl p-4 flex items-center gap-4">
                            <div className="w-12 h-12 rounded-lg bg-muted border border-border overflow-hidden shrink-0">
                                {product.image_url ? (
                                    <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center">
                                        <Package className="w-5 h-5 text-muted-foreground/30" />
                                    </div>
                                )}
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-foreground">{product.name}</p>
                                <p className="text-xs text-muted-foreground">{categories.find((c) => c.value === product.category)?.label} · ${product.price?.toFixed(2)}</p>
                                <p className="text-[10px] font-mono text-muted-foreground mt-1 truncate">{product.stripePriceId || "Not synchronized with Stripe"}</p>
                            </div>
                            <Button size="sm" variant="outline" onClick={() => syncProduct(product)} disabled={syncingId === product.id}>
                                {syncingId === product.id ? <Loader2 className="w-4 h-4 animate-spin" /> : product.stripePriceId ? "Resync" : "Sync"}
                            </Button>
                            <button onClick={() => handleDelete(product)} className="p-2 text-muted-foreground hover:text-destructive transition-colors">
                                <Trash2 className="w-4 h-4" />
                            </button>
                        </div>
                    ))}
                </div>
            ) : (
                <EmptyState
                    icon={Package}
                    title="No products"
                    description="Add products to populate the store."
                />
            )}
        </div>
    );
}
