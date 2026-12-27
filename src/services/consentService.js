import {
    addDoc,
    collection,
    doc,
    getDoc,
    getDocs,
    query,
    serverTimestamp,
    updateDoc,
    where,
} from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import { getBlob, ref, uploadBytes } from "firebase/storage";
import { auth, db, firebaseApp, storage } from "@/lib/firebase";

const functions = getFunctions(firebaseApp, "us-central1");
const ID_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_ID_BYTES = 8 * 1024 * 1024;
const MAX_PDF_BYTES = 15 * 1024 * 1024;

function requireUser() {
    if (!auth.currentUser) throw new Error("Authentication required");
    return auth.currentUser;
}

function safeExtension(file) {
    const byType = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
    return byType[file.type] || "bin";
}

export async function createConsentDraft(appointmentId, data) {
    const user = requireUser();
    if (!appointmentId) throw new Error("Choose a confirmed appointment first.");
    const created = await addDoc(collection(db, "consentForms"), {
        ...data,
        ownerId: user.uid,
        appointmentId,
        status: "draft",
        formVersion: 3,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    });
    return created.id;
}

export async function updateConsentDraft(consentId, data) {
    requireUser();
    await updateDoc(doc(db, "consentForms", consentId), {
        ...data,
        updatedAt: serverTimestamp(),
    });
}

export async function uploadGovernmentId(consentId, file) {
    const user = requireUser();
    if (!ID_TYPES.has(file.type)) throw new Error("Upload a JPG, PNG, or WebP image.");
    if (file.size > MAX_ID_BYTES) throw new Error("ID images must be 8 MB or smaller.");
    const storagePath = `users/${user.uid}/consents/${consentId}/government-id/id.${safeExtension(file)}`;
    await uploadBytes(ref(storage, storagePath), file, {
        contentType: file.type,
        customMetadata: { consentId, attachmentType: "government_id" },
    });
    const attachment = {
        type: "government_id",
        storagePath,
        contentType: file.type,
        size: file.size,
        originalName: file.name.slice(0, 160),
    };
    await updateConsentDraft(consentId, { idAttachment: attachment });
    return attachment;
}

export async function uploadConsentPdf(consentId, pdfBlob) {
    const user = requireUser();
    if (pdfBlob.type !== "application/pdf") throw new Error("The signed copy must be a PDF.");
    if (pdfBlob.size > MAX_PDF_BYTES) throw new Error("The signed PDF is too large.");
    const storagePath = `users/${user.uid}/consents/${consentId}/final/${crypto.randomUUID()}.pdf`;
    await uploadBytes(ref(storage, storagePath), pdfBlob, {
        contentType: "application/pdf",
        customMetadata: { consentId, attachmentType: "signed_consent" },
    });
    const document = { storagePath, contentType: "application/pdf", size: pdfBlob.size };
    await updateConsentDraft(consentId, { finalPdf: document });
    return document;
}

export async function readPrivateFile(storagePath) {
    requireUser();
    return getBlob(ref(storage, storagePath));
}

export async function getConsent(consentId) {
    requireUser();
    const snapshot = await getDoc(doc(db, "consentForms", consentId));
    return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
}

export async function finalizeConsent(consentId) {
    requireUser();
    const result = await httpsCallable(functions, "finalizeConsent")({ consentId });
    return result.data;
}

export async function listAppointmentConsents(appointmentId) {
    requireUser();
    const snapshot = await getDocs(query(collection(db, "consentForms"), where("appointmentId", "==", appointmentId)));
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function getConsentReview(consentId) {
    const snapshot = await getDoc(doc(db, "consentReviews", consentId));
    return snapshot.exists() ? snapshot.data() : null;
}

export async function reviewConsent(consentId, artistSignature, identityVerified) {
    const result = await httpsCallable(functions, "reviewConsent")({ consentId, artistSignature, identityVerified });
    return result.data;
}
