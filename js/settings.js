import { sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js";
import { auth } from "../script.js";
import { API_BASE_URL } from "./config.js";
import { requireAuth, showToast, updateHeaderProfile } from "./auth-guard.js";
import { api } from "./api.js";

async function checkSystemHealth() {
    const beText = document.getElementById("backendStatusText");
    const beBadge = document.getElementById("backendStatusBadge");
    const mlText = document.getElementById("mlHealthText");
    const mlBadge = document.getElementById("mlHealthBadge");

    try {
        const res = await fetch(`${API_BASE_URL}/health`);
        const health = await res.json();
        beText.textContent = `Connected (${health.firebase?.mode || "active"})`;
        beBadge.textContent = "Online";
        beBadge.className = "badge badge-success";

        if (health.mlService?.available && health.mlService?.model_loaded) {
            mlText.textContent = `${health.mlService.model_name} (${health.mlService.model_version})`;
            mlBadge.textContent = "Online";
            mlBadge.className = "badge badge-success";
        } else {
            mlText.textContent = health.mlService?.error || "ML microservice offline";
            mlBadge.textContent = "Offline";
            mlBadge.className = "badge badge-warning";
        }
    } catch (_err) {
        beText.textContent = `Unreachable at ${API_BASE_URL}`;
        beBadge.textContent = "Offline";
        beBadge.className = "badge badge-danger";
        mlText.textContent = "Requires backend connection";
        mlBadge.textContent = "Unknown";
    }
}

async function init() {
    const { user, session } = await requireAuth({ activeNav: "settings" });
    const alertEl = document.getElementById("settingsAlert");

    document.getElementById("settingsEmail").value = session?.user?.email || user.email || "";
    document.getElementById("settingsRole").value = (session?.user?.role || "msme").toUpperCase();
    document.getElementById("settingsFullName").value = session?.user?.fullName || "";
    document.getElementById("settingsPhone").value = session?.user?.phone || "";
    document.getElementById("prefScoreAlerts").checked =
        session?.user?.preferences?.scoreChangeAlerts ?? true;
    document.getElementById("prefEmailAlerts").checked =
        session?.user?.preferences?.emailAlerts ?? true;

    checkSystemHealth();

    document.getElementById("settingsForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        alertEl.className = "form-alert";

        const fullName = document.getElementById("settingsFullName").value.trim();
        const phone = document.getElementById("settingsPhone").value.trim();
        const preferences = {
            scoreChangeAlerts: document.getElementById("prefScoreAlerts").checked,
            emailAlerts: document.getElementById("prefEmailAlerts").checked
        };

        if (fullName.length < 2) {
            alertEl.textContent = "Full name must be at least 2 characters.";
            alertEl.className = "form-alert show error";
            return;
        }

        const btn = document.getElementById("saveSettingsBtn");
        btn.disabled = true;
        btn.textContent = "Saving...";

        try {
            const res = await api.put("/auth/settings", { fullName, phone, preferences });
            updateHeaderProfile({ ...session, user: res.user });
            alertEl.textContent = "Account settings saved successfully.";
            alertEl.className = "form-alert show success";
            showToast("Settings saved.", "success");
        } catch (err) {
            alertEl.textContent = err.message;
            alertEl.className = "form-alert show error";
        } finally {
            btn.disabled = false;
            btn.textContent = "Save Settings";
        }
    });

    document.getElementById("sendResetBtn").addEventListener("click", async () => {
        const email = user.email;
        if (!email) return;
        try {
            await sendPasswordResetEmail(auth, email);
            showToast(`Password reset email sent to ${email}.`, "success");
        } catch (err) {
            showToast("Failed to send reset email: " + err.message, "error");
        }
    });
}

init();
