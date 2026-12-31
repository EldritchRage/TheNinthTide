import { getFunctions, httpsCallable } from "firebase/functions";
import { firebaseApp } from "@/lib/firebase";

const functions = getFunctions(firebaseApp, "us-central1");

async function call(name, data = {}) {
    const result = await httpsCallable(functions, name)(data);
    return result.data;
}

export const commerceService = {
    syncProduct: (productId) => call("syncStripeProduct", { productId }),
    syncCatalog: () => call("syncStripeCatalog"),
    createMerchCheckout: (items) => call("createMerchCheckout", { items, origin: window.location.origin }),
    createServiceCheckout: (appointmentId) => call("createServiceCheckout", { appointmentId, origin: window.location.origin }),
    createPartyContributionCheckout: (amount) => call("createPartyContributionCheckout", { amount, origin: window.location.origin }),
    createMembershipCheckout: () => call("createMembershipCheckout", { origin: window.location.origin }),
    createGiftMembershipCheckout: (recipientEmail) => call("createGiftMembershipCheckout", { recipientEmail, origin: window.location.origin }),
    createCustomerPortal: () => call("createCustomerPortal", { origin: window.location.origin }),
    adminCancelMembership: (uid) => call("adminCancelMembership", { uid }),
    adminGiftMembership: (uid) => call("adminGiftMembership", { uid }),
    setClientBan: (data) => call("setClientBan", data),
    deleteClientAccount: (uid) => call("deleteClientAccount", { uid }),
};

export function redirectToCheckout(result) {
    if (!result?.url) throw new Error("Stripe did not return a checkout URL.");
    window.location.assign(result.url);
}
