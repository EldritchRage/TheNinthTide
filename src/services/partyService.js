import {
    addDoc,
    collection,
    deleteDoc,
    doc,
    onSnapshot,
    query,
    serverTimestamp,
    setDoc,
    where,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { visibleRecord } from "@/lib/recordVisibility";

const createdMillis = (value) => value?.createdAt?.toMillis?.() || 0;

function currentUser() {
    if (!auth.currentUser) throw new Error("Authentication required");
    return auth.currentUser;
}

function subscribe(name, callback, onError) {
    return onSnapshot(collection(db, name), (snapshot) => {
        const records = snapshot.docs
            .map((item) => ({ id: item.id, ...item.data() }))
            .filter((item) => visibleRecord(item))
            .sort((left, right) => createdMillis(left) - createdMillis(right));
        callback(records);
    }, onError);
}

export const partyService = {
    subscribeMessages: (callback, onError) => subscribe("partyMessages", callback, onError),
    subscribeDateSuggestions: (callback, onError) => subscribe("partyDateSuggestions", callback, onError),
    subscribeDateVotes: (callback, onError) => subscribe("partyDateVotes", callback, onError),
    subscribeReferences: (callback, onError) => subscribe("partyReferences", callback, onError),
    subscribeRsvps: (callback, onError) => subscribe("partyRsvps", callback, onError),
    subscribeContributions: (callback, onError) => subscribe("partyContributions", callback, onError),
    subscribeRelics: (callback, onError) => {
        const uid = currentUser().uid;
        return onSnapshot(query(collection(db, "relics"), where("ownerId", "==", uid)), (snapshot) => {
            callback(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })).sort((left, right) => createdMillis(left) - createdMillis(right)));
        }, onError);
    },
    subscribeSettings: (callback, onError) => onSnapshot(doc(db, "partySettings", "current"), (snapshot) => callback(snapshot.exists() ? snapshot.data() : { status: "active" }), onError),
    setPartyStatus: ({ status, reason = "" }) => setDoc(doc(db, "partySettings", "current"), {
        status,
        reason: reason.trim(),
        updatedAt: serverTimestamp(),
    }, { merge: true }),

    sendMessage: ({ body, senderName, photoURL = "" }) => {
        const user = currentUser();
        return addDoc(collection(db, "partyMessages"), {
            ownerId: user.uid,
            senderName,
            photoURL,
            body: body.trim(),
            createdAt: serverTimestamp(),
        });
    },
    setRsvp: ({ status, memberName }) => {
        const user = currentUser();
        return setDoc(doc(db, "partyRsvps", user.uid), {
            ownerId: user.uid,
            memberName,
            status,
            updatedAt: serverTimestamp(),
            createdAt: serverTimestamp(),
        }, { merge: true });
    },
    suggestDate: ({ date, memberName }) => {
        const user = currentUser();
        return addDoc(collection(db, "partyDateSuggestions"), {
            ownerId: user.uid,
            memberName,
            date,
            createdAt: serverTimestamp(),
        });
    },
    setDateVote: ({ suggestionId, voted }) => {
        const user = currentUser();
        const voteRef = doc(db, "partyDateVotes", `${suggestionId}_${user.uid}`);
        if (!voted) return deleteDoc(voteRef);
        return setDoc(voteRef, {
            ownerId: user.uid,
            suggestionId,
            createdAt: serverTimestamp(),
        });
    },
    addReference: ({ imageUrl, memberName, title, notes }) => {
        const user = currentUser();
        return addDoc(collection(db, "partyReferences"), {
            ownerId: user.uid,
            memberName,
            imageUrl,
            title: title.trim(),
            notes: notes.trim(),
            createdAt: serverTimestamp(),
        });
    },
    removeReference: (id) => deleteDoc(doc(db, "partyReferences", id)),
    awardRelic: ({ ownerId, memberName, title, category, icon, imageUrl = "" }) => addDoc(collection(db, "relics"), {
        ownerId,
        memberName,
        title: title.trim(),
        category,
        icon: icon.trim() || "✦",
        imageUrl,
        awardedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
    }),
};
