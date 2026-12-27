export class SupplierAdapter {
    constructor(id, name) { this.id = id; this.name = name; }
    async search() { return []; }
}

export class ManualCatalogSupplier extends SupplierAdapter {
    constructor(record) { super(record.id, record.name); this.record = record; }
    async search(sku) { return (this.record.products || []).filter((item) => !sku || item.sku === sku); }
}

export async function compareSupplierOffers(suppliers, sku, quantity = 1) {
    const offers = [];
    for (const supplier of suppliers) {
        for (const product of await supplier.search(sku)) {
            const merchandise = (Number(product.priceCents) || 0) * quantity;
            const shipping = Number(product.shippingCostCents) || 0;
            offers.push({ ...product, supplierId: supplier.id, supplierName: supplier.name, totalCents: merchandise + shipping, quantity });
        }
    }
    return offers.sort((a, b) => a.totalCents - b.totalCents);
}

export const cartTotals = (items) => items.reduce((result, item) => {
    const key = item.supplierName || "Unassigned Supplier";
    const total = (Number(item.priceCents) || 0) * (Number(item.quantity) || 1) + (Number(item.shippingCostCents) || 0);
    result.bySupplier[key] = (result.bySupplier[key] || 0) + total;
    result.totalCents += total;
    return result;
}, { bySupplier: {}, totalCents: 0 });
