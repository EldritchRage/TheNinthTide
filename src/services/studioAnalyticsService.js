const cents = (value) => Number(value) || 0;
const sum = (values) => values.reduce((total, value) => total + (Number(value) || 0), 0);

export function buildStudioAnalytics(sessions = []) {
    const supplyUsage = new Map();
    const styles = new Map();
    for (const session of sessions) {
        const style = session.tattooStyle || "Unspecified";
        const currentStyle = styles.get(style) || { count: 0, minutes: 0, cost: 0, revenue: 0 };
        currentStyle.count += 1;
        currentStyle.minutes += Number(session.timeSpentMinutes) || 0;
        currentStyle.cost += cents(session.supplyCostCents);
        currentStyle.revenue += cents(session.revenueCents);
        styles.set(style, currentStyle);
        for (const usage of session.supplies || []) {
            const current = supplyUsage.get(usage.name) || { quantity: 0, cost: 0, unit: usage.unit };
            current.quantity += Number(usage.quantity) || 0;
            current.cost += (Number(usage.quantity) || 0) * cents(usage.unitCostCents);
            supplyUsage.set(usage.name, current);
        }
    }
    const revenueCents = sum(sessions.map((item) => item.revenueCents));
    const supplyCostCents = sum(sessions.map((item) => item.supplyCostCents));
    return {
        tattooCount: sessions.length,
        averageMinutes: sessions.length ? Math.round(sum(sessions.map((item) => item.timeSpentMinutes)) / sessions.length) : 0,
        revenueCents,
        supplyCostCents,
        estimatedProfitCents: revenueCents - supplyCostCents,
        averageSupplyCostCents: sessions.length ? Math.round(supplyCostCents / sessions.length) : 0,
        supplyUsage: [...supplyUsage.entries()].map(([name, value]) => ({ name, ...value })).sort((a, b) => b.cost - a.cost),
        styles: [...styles.entries()].map(([name, value]) => ({ name, ...value, profit: value.revenue - value.cost })).sort((a, b) => b.profit - a.profit),
    };
}
