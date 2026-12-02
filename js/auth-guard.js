// =========================================================
// PROTECTED ROUTE GUARD, SIDEBAR NAVIGATION & UI HELPERS
// =========================================================

import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js";
import { auth, logoutUser } from "../script.js";
import { api } from "./api.js";

const NAV_ITEMS = [
    {
        id: "dashboard",
        href: "msme-dashboard.html",
        label: "Dashboard",
        icon: `<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>`
    },
    {
        id: "profile",
        href: "business-profile.html",
        label: "Business Profile",
        icon: `<svg viewBox="0 0 24 24"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/><path d="M9 9v.01"/><path d="M9 12v.01"/><path d="M9 15v.01"/></svg>`
    },
    {
        id: "assessment",
        href: "credit-assessment.html",
        label: "Credit Assessment",
        icon: `<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`
    },
    {
        id: "score",
        href: "credit-score.html",
        label: "Credit Score",
        icon: `<svg viewBox="0 0 24 24"><path d="M12 20a8 8 0 1 0-8-8"/><path d="M12 12l4-4"/><circle cx="12" cy="12" r="1.5"/></svg>`
    },
    {
        id: "analytics",
        href: "analytics.html",
        label: "Analytics",
        icon: `<svg viewBox="0 0 24 24"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`
    },
    {
        id: "recommendations",
        href: "recommendations.html",
        label: "Recommendations",
        icon: `<svg viewBox="0 0 24 24"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14"/></svg>`
    },
    {
        id: "history",
        href: "history.html",
        label: "Assessment History",
        icon: `<svg viewBox="0 0 24 24"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>`
    },
    {
        id: "notifications",
        href: "notifications.html",
        label: "Notifications",
        badgeId: "sidebarNotifBadge",
        icon: `<svg viewBox="0 0 24 24"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`
    },
    {
        id: "settings",
        href: "settings.html",
        label: "Settings",
        icon: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`
    },
    {
        id: "admin",
        href: "admin-dashboard.html",
        label: "Admin Console",
        adminOnly: true,
        icon: `<svg viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`
    }
];

export function renderSidebar(activeId, isAdmin = false) {
    const sidebar = document.getElementById("appSidebar");
    if (!sidebar) return;

    const linksHtml = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin)
        .map((item) => {
            const activeClass = item.id === activeId ? "active" : "";
            const badgeHtml = item.badgeId
                ? `<span class="nav-badge hidden" id="${item.badgeId}">0</span>`
                : "";
            return `
                <a href="${item.href}" class="nav-item ${activeClass}">
                    <span class="nav-icon">${item.icon}</span>
                    <span class="nav-label">${item.label}</span>
                    ${badgeHtml}
                </a>
            `;
        })
        .join("");

    sidebar.innerHTML = `
        <div class="sidebar-header">
            <a href="msme-dashboard.html" class="sidebar-logo">
                <div class="logo-icon">M</div>
                <div class="sidebar-logo-text">
                    <strong>MSME Credit</strong>
                    <span>Credit Platform</span>
                </div>
            </a>
            <button type="button" class="sidebar-close-btn" id="sidebarCloseBtn" aria-label="Close navigation menu">
                ✕
            </button>
        </div>

        <div class="sidebar-label">Menu</div>
        <nav class="sidebar-nav" aria-label="Sidebar Navigation">
            ${linksHtml}
        </nav>

        <div class="sidebar-footer">
            <button type="button" class="logout-btn" id="logoutBtn">
                <span class="nav-icon">
                    <svg viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
                </span>
                <span class="nav-label">Logout</span>
            </button>
        </div>
    `;

    bindDrawerEvents();
}

function bindDrawerEvents() {
    const sidebar = document.getElementById("appSidebar");
    const overlay = document.getElementById("sidebarOverlay");
    const openBtn = document.getElementById("mobileMenuBtn");
    const closeBtn = document.getElementById("sidebarCloseBtn");
    const logoutBtn = document.getElementById("logoutBtn");

    function closeDrawer() {
        sidebar?.classList.remove("open");
        overlay?.classList.remove("active");
    }

    function openDrawer() {
        sidebar?.classList.add("open");
        overlay?.classList.add("active");
    }

    openBtn?.addEventListener("click", openDrawer);
    closeBtn?.addEventListener("click", closeDrawer);
    overlay?.addEventListener("click", closeDrawer);

    logoutBtn?.addEventListener("click", async () => {
        logoutBtn.disabled = true;
        await logoutUser("../index.html");
    });
}

export function showToast(message, type = "info") {
    let container = document.getElementById("toastContainer");
    if (!container) {
        container = document.createElement("div");
        container.id = "toastContainer";
        container.className = "toast-container";
        document.body.appendChild(container);
    }
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
        toast.remove();
    }, 4200);
}

export function formatCurrencyINR(value) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) {
        return "—";
    }
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0
    }).format(Number(value));
}

export function formatDate(isoOrDate) {
    if (!isoOrDate) return "—";
    const d = new Date(isoOrDate);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("en-IN", {
        year: "numeric",
        month: "short",
        day: "numeric"
    });
}

export function escapeHtml(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

export function updateHeaderProfile(profile) {
    const nameEl = document.getElementById("headerUserName");
    const roleEl = document.getElementById("headerUserRole");
    const avatarEl = document.getElementById("headerUserAvatar");

    const displayName =
        profile?.businessName ||
        profile?.user?.fullName ||
        profile?.user?.email ||
        "Account";

    if (nameEl) nameEl.textContent = displayName;
    if (roleEl) roleEl.textContent = profile?.user?.role || "msme";
    if (avatarEl) avatarEl.textContent = displayName.trim().charAt(0).toUpperCase() || "M";
}

export function updateNotificationBadges(unreadCount) {
    const sidebarBadge = document.getElementById("sidebarNotifBadge");
    const headerDot = document.getElementById("headerBellDot");
    const count = Number(unreadCount) || 0;

    if (sidebarBadge) {
        if (count > 0) {
            sidebarBadge.textContent = count > 99 ? "99+" : String(count);
            sidebarBadge.classList.remove("hidden");
        } else {
            sidebarBadge.classList.add("hidden");
        }
    }
    if (headerDot) {
        headerDot.classList.toggle("visible", count > 0);
    }
}

export function requireAuth({ activeNav, adminOnly = false } = {}) {
    // Render skeleton sidebar immediately while auth resolves
    renderSidebar(activeNav, false);

    return new Promise((resolve) => {
        const unsubscribe = onAuthStateChanged(auth, async (user) => {
            unsubscribe();
            if (!user) {
                const next = encodeURIComponent(window.location.pathname + window.location.search);
                window.location.href = `login.html?next=${next}`;
                return;
            }

            let sessionInfo = null;
            try {
                sessionInfo = await api.get("/auth/me");
            } catch (err) {
                console.warn("Session verification warning:", err.message);
                sessionInfo = {
                    user: {
                        uid: user.uid,
                        email: user.email,
                        fullName: user.displayName || user.email,
                        role: "msme"
                    },
                    businessName: null,
                    unreadNotifications: 0,
                    backendOffline: err.status === 0
                };
            }

            const role = sessionInfo?.user?.role || "msme";
            const isAdmin = role === "admin";

            if (adminOnly && !isAdmin) {
                showToast("Administrator access required.", "error");
                window.location.href = "msme-dashboard.html";
                return;
            }

            renderSidebar(activeNav, isAdmin);
            updateHeaderProfile(sessionInfo);
            updateNotificationBadges(sessionInfo?.unreadNotifications || 0);

            resolve({ user, session: sessionInfo });
        });
    });
}
