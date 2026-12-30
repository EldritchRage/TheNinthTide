import { addDoc, collection, doc, getDoc, getDocs, onSnapshot, query, orderBy, limit, serverTimestamp } from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import { getBlob, ref, uploadBytes } from "firebase/storage";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { auth, db, firebaseApp, storage } from "@/lib/firebase";

const functions = getFunctions(firebaseApp, "us-central1");
export const StudioTools = registerPlugin("StudioTools");
export const nativeStudioTools = () => Capacitor.getPlatform() === "android";
const call = async (name, data) => (await httpsCallable(functions, name)(data)).data;
export const workflowService = {
    calendar: (date) => call("getStudioCalendar", { date }),
    saveLead: (data) => call("saveStudioLead", data),
    savePolicy: (data) => call("saveStudioPolicy", data),
    checkSlot: (data) => call("checkStudioSlot", data),
    scheduleLead: async (data) => { const result = await call("scheduleStudioLead", data); return workflowService.writeBookingToFamilyCalendar(result); },
    saveOpening: async (data) => { await workflowService.refreshSelectedCalendar(); return call("saveStudioOpening", data); },
    approveAppointment: async (appointmentId) => { await workflowService.refreshSelectedCalendar(); const result = await call("approveStudioAppointment", { appointmentId }); return workflowService.writeBookingToFamilyCalendar(result); },
    sendDesign: (data) => call("sendStudioDesign", data),
    supplyReview: () => call("getStudioSupplyReview", {}),
    respondDesign: (data) => call("respondStudioDesign", data),
    subscribeLeads: (callback, error) => onSnapshot(query(collection(db, "studioLeads"), orderBy("updatedAt", "desc"), limit(150)), (snapshot) => callback(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })).filter((item) => !item.archived)), error),
    subscribePolicy: (callback, error) => onSnapshot(doc(db, "studioWorkflow", "policy"), (snapshot) => callback({ timeZone: "America/Chicago", blockedWindows: [], bufferMinutes: 0, familyCalendarRequired: false, ...snapshot.data() }), error),
    subscribeFamily: (callback, error) => onSnapshot(doc(db, "studioWorkflow", "familyBusy"), (snapshot) => callback(snapshot.data() || null), error),
    subscribeDesign: (id, callback, error) => onSnapshot(doc(db, "designApprovals", id), (snapshot) => callback(snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null), error),
    designBlob: (path) => getBlob(ref(storage, path)),
    uploadDesign: async (file, clientId) => {
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size >= 8 * 1024 * 1024) throw new Error("Use JPG, PNG, or WebP under 8 MB.");
        const path = `designs/${clientId}/${crypto.randomUUID()}/${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        await uploadBytes(ref(storage, path), file, { contentType: file.type });
        return path;
    },
    syncCalendar: async (calendarId, timeZone = "America/Chicago") => {
        const busy = await StudioTools.calendarBusy({ calendarId, timeZone });
        const result = await call("syncStudioFamilyBusy", busy);
        localStorage.setItem(`ninthtide-family-calendar-${auth.currentUser.uid}`, calendarId);
        return result;
    },
    refreshSelectedCalendar: async (timeZone) => {
        const selected = localStorage.getItem(`ninthtide-family-calendar-${auth.currentUser.uid}`);
        if (nativeStudioTools() && selected) {
            const zone = timeZone || (await getDoc(doc(db, "studioWorkflow", "policy"))).data()?.timeZone || "America/Chicago";
            await workflowService.syncCalendar(selected, zone);
        }
    },
    // Kyle Dec 30 2026: mirror approved bookings to the Google Family calendar
    // (FamilyWall is read-only on Android) so Shelby/Tricia are not blindsided.
    writeBookingToFamilyCalendar: async (result) => {
        try {
            const calendarId = localStorage.getItem(`ninthtide-write-calendar-${auth.currentUser.uid}`);
            if (!nativeStudioTools() || !calendarId || !result?.date || !result?.time) return { ...result, familyCalendarWritten: false };
            const start = new Date(`${result.date}T${result.time}`).getTime();
            const end = start + Math.round(Number(result.estimated_hours || 1) * 3600000);
            const written = await StudioTools.writeCalendarEvent({
                calendarId,
                title: `TK ${result.clientName || "Tattoo appointment"}`.trim(),
                description: `Booked in The Ninth Tide. Appointment ${result.appointmentId || ""}`.trim(),
                startMillis: start, endMillis: end, timeZone: "America/Chicago",
            });
            return { ...result, familyCalendarWritten: true, familyCalendarDuplicate: Boolean(written.duplicate) };
        } catch (error) {
            console.warn("Family calendar write failed", error);
            return { ...result, familyCalendarWritten: false, familyCalendarError: error?.message || "Calendar write failed." };
        }
    },
    setWriteCalendar: (calendarId) => { if (calendarId) localStorage.setItem(`ninthtide-write-calendar-${auth.currentUser.uid}`, calendarId); else localStorage.removeItem(`ninthtide-write-calendar-${auth.currentUser.uid}`); },
    getWriteCalendar: () => localStorage.getItem(`ninthtide-write-calendar-${auth.currentUser.uid}`) || "",
    listOffers: async () => (await getDocs(collection(db, "supplyOffers"))).docs.map((item) => ({ id: item.id, ...item.data() })),
    saveOffer: (data) => addDoc(collection(db, "supplyOffers"), { ...data, createdAt: serverTimestamp(), createdBy: auth.currentUser.uid }),
};
