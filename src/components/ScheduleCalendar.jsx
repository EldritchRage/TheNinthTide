import { useEffect, useState } from "react";
import { workflowService } from "@/services/workflowService";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";

const localDate = (value) => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
export default function ScheduleCalendar() {
    const { role } = useAuth();
    const staff = ["admin", "artist"].includes(role);
    const [date, setDate] = useState(localDate(new Date()));
    const [data, setData] = useState(null);
    const [error, setError] = useState("");
    const [revision, setRevision] = useState(0);
    useEffect(() => {
        let active = true;
        setData(null); setError("");
        (staff ? workflowService.refreshSelectedCalendar() : Promise.resolve()).then(() => workflowService.calendar(date)).then((result) => { if (active) setData(result); }).catch((err) => { if (active) setError(err.message || "Unable to load calendar."); });
        return () => { active = false; };
    }, [date, revision, staff]);
    const selected = new Date(`${date}T12:00:00`);
    const monthStart = new Date(selected.getFullYear(), selected.getMonth(), 1);
    const days = new Date(selected.getFullYear(), selected.getMonth() + 1, 0).getDate();
    const move = (amount) => setDate(localDate(new Date(selected.getFullYear(), selected.getMonth() + amount, 1)));
    const colors = { bill: "border-red-500 bg-red-500/10", tattoo: "border-orange-500 bg-orange-500/10", obligation_yellow: "border-yellow-400 bg-yellow-400/10", obligation_blue: "border-blue-500 bg-blue-500/10", unknown: "border-slate-400 bg-slate-400/10", opening: "border-emerald-500 bg-emerald-500/10", unavailable: "border-slate-400 bg-slate-400/10" };
    const isAllDay = (event) => event.endMillis - event.startMillis >= 23 * 3600000;
    const clock = (millis) => new Date(millis).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", timeZone: data.timeZone });
    return <section className="border border-border rounded-xl p-3 sm:p-5 mb-8 space-y-4 min-w-0" aria-label="Studio schedule calendar">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-heading text-xl">Studio Calendar</h2><Button variant="outline" onClick={() => setRevision((value) => value + 1)}>Refresh</Button></div>
        {staff && <div className="flex flex-wrap gap-3 text-sm"><span className="text-orange-400">TK marker: blocks bookings</span><span>No TK marker: does not block</span></div>}
        <div className="grid md:grid-cols-2 gap-5">
            <div><div className="flex items-center justify-between gap-2 mb-3"><Button variant="ghost" aria-label="Previous month" onClick={() => move(-1)}>Previous</Button><p className="text-sm font-medium text-center">{selected.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</p><Button variant="ghost" aria-label="Next month" onClick={() => move(1)}>Next</Button></div>
                <div className="grid grid-cols-7 gap-1 text-center">{["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day) => <span key={day} className="text-sm text-muted-foreground">{day}</span>)}{Array.from({ length: monthStart.getDay() }, (_, index) => <span key={`blank${index}`} />)}{Array.from({ length: days }, (_, index) => {
                    const day = localDate(new Date(selected.getFullYear(), selected.getMonth(), index + 1));
                    return <button key={day} onClick={() => setDate(day)} aria-label={day} aria-pressed={day === date} className={`min-h-11 rounded-md text-sm ${day === date ? "bg-primary text-primary-foreground" : "hover:bg-muted border border-border"}`}>{index + 1}</button>;
                })}</div>
            </div>
            <div className="min-w-0"><h3 className="font-medium mb-2">{selected.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</h3>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}{!data && !error && <p role="status">Loading schedule…</p>}{data && <><p className="text-sm text-muted-foreground mb-3">{data.timeZone} · Select a day to see its blocks.</p>{!data.coverage && <p className="text-sm text-accent mb-3">Family calendar coverage is missing for this date. Availability is unconfirmed.</p>}{data.syncedAtMillis && <p className="text-sm text-muted-foreground mb-3">Calendar last synced {new Date(data.syncedAtMillis).toLocaleString()}{staff && data.calendarAgeMillis != null ? ` (${Math.max(0, Math.round(data.calendarAgeMillis / 60000))} min old${data.calendarStale ? " - stale, bookings warn but allow up to 24h" : ""})` : ""}.</p>}<div className="space-y-2 max-h-[28rem] overflow-y-auto">{data.events.map((event, index) => <article key={index} className={`border-l-4 rounded-md p-3 break-words ${colors[event.category] || colors.unknown}`}><p className="text-sm font-medium">{clock(event.startMillis)} – {clock(event.endMillis)}</p><p>{event.title}</p>{staff && event.detail && <p className="text-sm text-muted-foreground whitespace-pre-wrap">{event.detail}</p>}</article>)}{!data.events.length && <p className="text-sm text-muted-foreground">No recorded blocks. Appointment requests still require studio confirmation.</p>}</div>{staff && <p className="text-sm text-muted-foreground mt-3">FamilyWall supplies busy times only; titles are checked on your phone for the TK marker and never imported. Openings, appointment details, and scheduling rules appear here.</p>}</>}</div>
        </div>
    </section>;
}
