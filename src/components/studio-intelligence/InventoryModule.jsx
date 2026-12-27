import { useEffect, useState } from "react";
import { AlertTriangle, Loader2, PackagePlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { studioIntelligenceService as service } from "@/services/studioIntelligenceService";

const empty = { name: "", category: "needles", brand: "", variant: "", currentQuantity: "", unit: "each", unitCost: "", vendor: "", vendorUrl: "", minimumStockLevel: "", reorderThreshold: "", sku: "", expirationDate: "", preferredVendor: false };
const categories = ["needles", "ink", "glide", "barrier film", "razors", "ink caps", "paper towels", "medical", "cleaning", "merchandise", "other"];

export default function InventoryModule({ onChanged }) {
    const [items, setItems] = useState([]);
    const [form, setForm] = useState(empty);
    const [busy, setBusy] = useState(false);
    const load = async () => setItems((await service.listInventory()).sort((a, b) => a.name?.localeCompare(b.name)));
    useEffect(() => { load(); }, []);
    const save = async () => {
        if (!form.name.trim()) return;
        setBusy(true);
        await service.createInventoryItem({ ...form, currentQuantity: Number(form.currentQuantity) || 0, unitCostCents: Math.round((Number(form.unitCost) || 0) * 100), minimumStockLevel: Number(form.minimumStockLevel) || 0, reorderThreshold: Number(form.reorderThreshold) || 0 });
        setForm(empty); await load(); onChanged?.(); setBusy(false);
    };
    return <div className="space-y-5">
        <section className="bg-card border border-border rounded-xl p-5">
            <h3 className="font-heading text-xl flex items-center gap-2"><PackagePlus className="w-5 h-5 text-accent" /> Add Inventory Item</h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
                <Input placeholder="Item name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{categories.map((item) => <option key={item}>{item}</option>)}</select>
                <Input placeholder="Brand" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} />
                <Input placeholder="Configuration / color / size" value={form.variant} onChange={(e) => setForm({ ...form, variant: e.target.value })} />
                <Input type="number" placeholder="Current quantity" value={form.currentQuantity} onChange={(e) => setForm({ ...form, currentQuantity: e.target.value })} />
                <Input placeholder="Unit (each, oz, roll)" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
                <Input type="number" step="0.01" placeholder="Cost per unit ($)" value={form.unitCost} onChange={(e) => setForm({ ...form, unitCost: e.target.value })} />
                <Input placeholder="SKU" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
                <Input placeholder="Vendor" value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} />
                <Input type="url" placeholder="Vendor URL" value={form.vendorUrl} onChange={(e) => setForm({ ...form, vendorUrl: e.target.value })} />
                <Input type="number" placeholder="Minimum stock" value={form.minimumStockLevel} onChange={(e) => setForm({ ...form, minimumStockLevel: e.target.value })} />
                <Input type="number" placeholder="Reorder threshold" value={form.reorderThreshold} onChange={(e) => setForm({ ...form, reorderThreshold: e.target.value })} />
                <Input type="date" value={form.expirationDate} onChange={(e) => setForm({ ...form, expirationDate: e.target.value })} />
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.preferredVendor} onChange={(e) => setForm({ ...form, preferredVendor: e.target.checked })} /> Preferred vendor</label>
            </div>
            <Button className="mt-4" disabled={busy || !form.name.trim()} onClick={save}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save Inventory Item"}</Button>
        </section>
        <section className="bg-card border border-border rounded-xl overflow-hidden">
            <div className="grid grid-cols-[1fr_auto_auto] gap-3 p-3 text-xs uppercase tracking-wider text-muted-foreground border-b border-border"><span>Item</span><span>Stock</span><span>Actions</span></div>
            {items.map((item) => { const low = Number(item.currentQuantity) <= Number(item.reorderThreshold ?? item.minimumStockLevel ?? 0); return <div key={item.id} className="grid grid-cols-[1fr_auto_auto] items-center gap-3 p-4 border-b border-border last:border-0">
                <div><p className="text-sm font-medium flex items-center gap-2">{low && <AlertTriangle className="w-4 h-4 text-accent" />}{item.name}</p><p className="text-xs text-muted-foreground">{item.brand} {item.variant} · {item.category} · {item.vendor || "No vendor"}</p></div>
                <span className={low ? "text-accent font-medium" : "text-sm"}>{item.currentQuantity} {item.unit}</span>
                <div className="flex"><Button size="sm" variant="ghost" onClick={async () => { const value = window.prompt(`Set current ${item.name} quantity (${item.unit})`, String(item.currentQuantity)); if (value !== null && Number(value) >= 0) { await service.updateInventoryItem(item.id, { currentQuantity: Number(value) }); load(); onChanged?.(); } }}>Adjust</Button><Button size="sm" variant="ghost" className="text-destructive" onClick={async () => { if (window.confirm(`Delete ${item.name}?`)) { await service.deleteInventoryItem(item.id); load(); onChanged?.(); } }}><Trash2 className="w-4 h-4" /></Button></div>
            </div>; })}
            {!items.length && <p className="p-8 text-center text-sm text-muted-foreground">Add your first supply to begin tracking consumption.</p>}
        </section>
    </div>;
}
