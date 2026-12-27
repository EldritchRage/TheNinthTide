import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { auth, storage } from "@/lib/firebase";

const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
const maxFileSize = 10 * 1024 * 1024;

export async function uploadUserFile(file, category = "uploads") {
    const user = auth.currentUser;
    if (!user) throw new Error("Authentication required");
    if (!allowedTypes.has(file.type)) throw new Error("Only JPG, PNG, WebP, and PDF files are supported.");
    if (file.size > maxFileSize) throw new Error("Files must be 10 MB or smaller.");

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const objectRef = ref(storage, `users/${user.uid}/${category}/${crypto.randomUUID()}-${safeName}`);
    await uploadBytes(objectRef, file, { contentType: file.type });
    return getDownloadURL(objectRef);
}
