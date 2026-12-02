const fs = require("fs");
const path = require("path");
const admin = require("firebase-admin");

let initialized = false;
let firestoreInstance = null;
let authInstance = null;
let firebaseMode = "unconfigured";

function loadServiceAccount() {
    if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
        return JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
    }

    const candidatePaths = [
        process.env.FIREBASE_SERVICE_ACCOUNT_PATH,
        path.join(__dirname, "..", "serviceAccountKey.json")
    ].filter(Boolean);

    for (const candidate of candidatePaths) {
        const resolved = path.isAbsolute(candidate)
            ? candidate
            : path.resolve(process.cwd(), candidate);
        if (fs.existsSync(resolved)) {
            const raw = fs.readFileSync(resolved, "utf8");
            return JSON.parse(raw);
        }
    }
    return null;
}

function initFirebase() {
    if (initialized) {
        return { admin, auth: authInstance, db: firestoreInstance, mode: firebaseMode };
    }

    const projectId = process.env.FIREBASE_PROJECT_ID || "msme-credit-platform";
    const serviceAccount = loadServiceAccount();

    if (admin.apps.length === 0) {
        if (serviceAccount) {
            admin.initializeApp({
                credential: admin.credential.cert(serviceAccount),
                projectId: serviceAccount.project_id || projectId
            });
            firebaseMode = "service-account";
        } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
            admin.initializeApp({
                credential: admin.credential.applicationDefault(),
                projectId
            });
            firebaseMode = "application-default";
        } else if (process.env.FIRESTORE_EMULATOR_HOST) {
            admin.initializeApp({ projectId });
            firebaseMode = "emulator";
        } else {
            // Initialize app with projectId so verifyIdToken can still verify public Google JWT keys
            admin.initializeApp({ projectId });
            firebaseMode = "auth-only";
        }
    }

    authInstance = admin.auth();

    if (
        firebaseMode === "service-account" ||
        firebaseMode === "application-default" ||
        firebaseMode === "emulator"
    ) {
        firestoreInstance = admin.firestore();
        firestoreInstance.settings({ ignoreUndefinedProperties: true });
    } else {
        firestoreInstance = null;
    }

    initialized = true;
    return { admin, auth: authInstance, db: firestoreInstance, mode: firebaseMode };
}

function getFirebaseStatus() {
    const state = initFirebase();
    return {
        mode: state.mode,
        firestoreConnected: Boolean(state.db),
        devMemoryStoreEnabled:
            process.env.NODE_ENV !== "production" &&
            process.env.USE_DEV_MEMORY_STORE === "true"
    };
}

module.exports = {
    initFirebase,
    getFirebaseStatus
};
