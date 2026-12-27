export function generateRecommendations({ sessions = [], inventory = [], analytics }) {
    const recommendations = [];
    const lowStock = inventory.filter((item) => Number(item.currentQuantity) <= Number(item.reorderThreshold ?? item.minimumStockLevel ?? 0));
    if (lowStock.length) recommendations.push(`${lowStock.length} item${lowStock.length === 1 ? " has" : "s have"} reached a reorder threshold.`);
    const top = analytics?.supplyUsage?.[0];
    if (top) recommendations.push(`${top.name} is your highest-cost consumed supply in the recorded dataset.`);
    if (analytics?.averageMinutes) recommendations.push(`Recorded tattoos average ${analytics.averageMinutes} minutes from setup to completion.`);
    const capCounts = new Map();
    sessions.forEach((session) => (session.inkUsages || []).forEach((ink) => capCounts.set(ink.capSize, (capCounts.get(ink.capSize) || 0) + 1)));
    const favoriteCap = [...capCounts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (favoriteCap) recommendations.push(`${favoriteCap[0]} ink caps are the most frequently logged cap size.`);
    return recommendations;
}
