// =========================================================
// FIREBASE INITIALIZATION & SHARED HELPERS
// =========================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-app.js";
import {
    getAuth,
    setPersistence,
    browserLocalPersistence,
    signOut
} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";

// Existing project Firebase web configuration
export const firebaseConfig = {
    apiKey: "AIzaSyC6BNMVXpbFPLQ7i_RP4ypS8GxaRaVQEpk",
    authDomain: "msme-credit-platform.firebaseapp.com",
    projectId: "msme-credit-platform",
    storageBucket: "msme-credit-platform.firebasestorage.app",
    messagingSenderId: "110149973204",
    appId: "1:110149973204:web:80f2738991f9544d703741",
    measurementId: "G-3FBWLCJ9F9"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// Ensure session persists cleanly across reloads
setPersistence(auth, browserLocalPersistence).catch((err) => {
    console.warn("Auth persistence warning:", err.message);
});

// Expose globally for page scripts
window.firebaseApp = app;
window.auth = auth;
window.db = db;

export async function logoutUser(redirectTo = "../index.html") {
    await signOut(auth);
    window.location.href = redirectTo;
}

window.logoutUser = logoutUser;
