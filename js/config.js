// =========================================================
// FRONTEND CONFIGURATION
// =========================================================

const isLocalHost =
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1";

// Override window.MSME_API_BASE_URL in deployment if hosted on a separate domain
export const API_BASE_URL =
    window.MSME_API_BASE_URL ||
    localStorage.getItem("msme_api_base_url") ||
    (isLocalHost
        ? "http://localhost:5000/api"
        : "https://msme-credit-backend.onrender.com/api");

export const FIREBASE_SDK_VERSION = "13.1.0";
