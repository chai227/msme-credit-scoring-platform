/**
 * Server-side CLI utility to grant administrator custom claims and Firestore role
 * to a specific user UID. Never run from frontend.
 *
 * Usage:
 *   node scripts/setAdminRole.js <FIREBASE_USER_UID> [admin|msme|lender]
 */
require("dotenv").config();
const { initFirebase } = require("../config/firebase");

async function main() {
    const uid = process.argv[2];
    const role = process.argv[3] || "admin";

    if (!uid) {
        console.error("Usage: node scripts/setAdminRole.js <FIREBASE_USER_UID> [admin|msme|lender]");
        process.exit(1);
    }

    if (!["admin", "msme", "lender"].includes(role)) {
        console.error("Role must be one of: admin, msme, lender");
        process.exit(1);
    }

    const { auth, db, mode } = initFirebase();
    if (!db || (mode !== "service-account" && mode !== "application-default")) {
        console.error(
            "Error: Firebase Admin credentials (serviceAccountKey.json) are required to set custom claims."
        );
        process.exit(1);
    }

    await auth.setCustomUserClaims(uid, { role, admin: role === "admin" });
    await db
        .collection("users")
        .doc(uid)
        .set({ role, updatedAt: new Date().toISOString() }, { merge: true });

    console.log(`Success: Set role='${role}' and custom claims on user ${uid}.`);
    console.log("Note: The user must sign out and sign back in (or refresh token) to receive the new claim.");
    process.exit(0);
}

main().catch((err) => {
    console.error("Failed to set role:", err);
    process.exit(1);
});
