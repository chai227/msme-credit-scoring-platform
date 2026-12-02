require("dotenv").config();

const { createApp } = require("./app");
const { getFirebaseStatus } = require("./config/firebase");

const PORT = Number(process.env.PORT || 5000);
const app = createApp();

app.listen(PORT, () => {
    const fb = getFirebaseStatus();
    console.log(`[MSME Backend] Listening on http://localhost:${PORT}`);
    console.log(
        `[MSME Backend] Firebase mode=${fb.mode}, firestoreConnected=${fb.firestoreConnected}, devMemoryStore=${fb.devMemoryStoreEnabled}`
    );
    if (!fb.firestoreConnected && !fb.devMemoryStoreEnabled) {
        console.warn(
            "[MSME Backend] WARNING: No Firebase Admin serviceAccountKey.json configured. Set FIREBASE_SERVICE_ACCOUNT_PATH or USE_DEV_MEMORY_STORE=true for local testing."
        );
    }
});
