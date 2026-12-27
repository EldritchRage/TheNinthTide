export function parseCalendarDate(value) {
    if (!value) return null;
    if (typeof value?.toDate === "function") return value.toDate();
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
        const [year, month, day] = value.split("-").map(Number);
        return new Date(year, month - 1, day);
    }
    return new Date(value);
}

export function formatCalendarDate(value, options) {
    const date = parseCalendarDate(value);
    return date && !Number.isNaN(date.getTime())
        ? date.toLocaleDateString("en-US", options)
        : "";
}
