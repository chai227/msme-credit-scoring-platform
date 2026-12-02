// =========================================================
// AUTHENTICATED REST API CLIENT
// =========================================================

import { API_BASE_URL } from "./config.js";
import { auth } from "../script.js";

export class ApiError extends Error {
    constructor(message, status, details = null) {
        super(message);
        this.name = "ApiError";
        this.status = status;
        this.details = details;
    }
}

async function getBearerToken() {
    const user = auth.currentUser;
    if (!user) {
        throw new ApiError("Authentication required. Please log in.", 401);
    }
    return user.getIdToken();
}

export async function apiRequest(path, options = {}) {
    const token = await getBearerToken();
    const headers = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...(options.headers || {})
    };

    let response;
    try {
        response = await fetch(`${API_BASE_URL}${path}`, {
            ...options,
            headers
        });
    } catch (networkErr) {
        throw new ApiError(
            `Cannot reach backend API at ${API_BASE_URL}. Ensure the Node.js server is running.`,
            0,
            { originalError: networkErr.message }
        );
    }

    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json")
        ? await response.json()
        : { message: await response.text() };

    if (!response.ok) {
        throw new ApiError(
            payload.error || payload.message || `Request failed (${response.status})`,
            response.status,
            payload.details || payload
        );
    }

    return payload;
}

export const api = {
    get: (path) => apiRequest(path, { method: "GET" }),
    post: (path, body) =>
        apiRequest(path, { method: "POST", body: JSON.stringify(body) }),
    put: (path, body) =>
        apiRequest(path, { method: "PUT", body: JSON.stringify(body) }),
    patch: (path, body) =>
        apiRequest(path, { method: "PATCH", body: JSON.stringify(body) }),
    delete: (path) => apiRequest(path, { method: "DELETE" })
};
