const functions = require("firebase-functions/v1");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getMessaging } = require("firebase-admin/messaging");
const { createAccountNotifier } = require("./account-alert-service");

exports.notifyAccountCreated = functions.region("us-central1").runWith({ failurePolicy: true }).auth.user().onCreate((user) =>
    createAccountNotifier({ db: getFirestore(), messaging: getMessaging(), timestamp: () => FieldValue.serverTimestamp() })(user)
);
