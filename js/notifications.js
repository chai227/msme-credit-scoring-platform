import {
    requireAuth,
    formatDate,
    escapeHtml,
    showToast,
    updateNotificationBadges
} from "./auth-guard.js";
import { api } from "./api.js";

let allNotifications = [];

function renderNotifications(filter = "all") {
    const listEl = document.getElementById("notificationsList");
    const emptyEl = document.getElementById("notifEmpty");
    const contentEl = document.getElementById("notifContent");

    const filtered =
        filter === "unread" ? allNotifications.filter((n) => !n.read) : allNotifications;

    if (filtered.length === 0) {
        contentEl.classList.add("hidden");
        emptyEl.classList.remove("hidden");
        return;
    }

    emptyEl.classList.add("hidden");
    contentEl.classList.remove("hidden");

    listEl.innerHTML = filtered
        .map(
            (n) => `
        <div class="notification-item ${n.read ? "" : "unread"}">
            <div class="notification-item-body">
                <strong>${escapeHtml(n.title)}</strong>
                <p>${escapeHtml(n.message)}</p>
                <span class="notification-item-time">${formatDate(n.createdAt)} · ${escapeHtml(n.type)}</span>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                <span class="badge ${n.read ? "badge-neutral" : "badge-info"}">${
                n.read ? "Read" : "Unread"
            }</span>
                ${
                    !n.read
                        ? `<button type="button" class="btn btn-outline btn-sm mark-read-btn" data-id="${escapeHtml(n.id)}">Mark Read</button>`
                        : ""
                }
            </div>
        </div>`
        )
        .join("");

    listEl.querySelectorAll(".mark-read-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
            btn.disabled = true;
            try {
                await api.patch(`/notifications/${encodeURIComponent(btn.dataset.id)}/read`, {});
                await loadNotifications();
                showToast("Notification marked as read.", "success");
            } catch (err) {
                showToast(err.message, "error");
                btn.disabled = false;
            }
        });
    });
}

async function loadNotifications() {
    const loadingEl = document.getElementById("notifLoading");
    const alertEl = document.getElementById("notifAlert");
    const filterEl = document.getElementById("notifFilter");

    try {
        const res = await api.get("/notifications");
        loadingEl.classList.add("hidden");
        allNotifications = res.notifications || [];
        updateNotificationBadges(res.unreadCount || 0);
        renderNotifications(filterEl.value);
    } catch (err) {
        loadingEl.classList.add("hidden");
        alertEl.textContent = err.message;
        alertEl.className = "form-alert show error";
    }
}

async function init() {
    await requireAuth({ activeNav: "notifications" });
    await loadNotifications();

    document.getElementById("notifFilter").addEventListener("change", (e) => {
        renderNotifications(e.target.value);
    });

    document.getElementById("markAllReadBtn").addEventListener("click", async () => {
        try {
            const res = await api.patch("/notifications/read-all", {});
            await loadNotifications();
            showToast(`Marked ${res.markedCount || 0} notification(s) as read.`, "success");
        } catch (err) {
            showToast(err.message, "error");
        }
    });
}

init();
