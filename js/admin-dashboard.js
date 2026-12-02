import { requireAuth, formatDate, escapeHtml, showToast } from "./auth-guard.js";
import { api } from "./api.js";

function riskBadge(cat) {
    if (cat === "Low Risk") return "badge-success";
    if (cat === "Moderate Risk") return "badge-warning";
    return "badge-danger";
}

function renderRiskChart(dist) {
    const canvas = document.getElementById("adminRiskChart");
    if (!canvas || typeof Chart === "undefined") return;
    new Chart(canvas, {
        type: "doughnut",
        data: {
            labels: ["Low Risk", "Moderate Risk", "High Risk"],
            datasets: [
                {
                    data: [dist["Low Risk"] || 0, dist["Moderate Risk"] || 0, dist["High Risk"] || 0],
                    backgroundColor: ["#16804b", "#d97706", "#b91c1c"]
                }
            ]
        },
        options: { responsive: true, maintainAspectRatio: false }
    });
}

async function init() {
    await requireAuth({ activeNav: "admin", adminOnly: true });

    const loadingEl = document.getElementById("adminLoading");
    const contentEl = document.getElementById("adminContent");
    const alertEl = document.getElementById("adminAlert");

    try {
        const [stats, usersRes, asmRes] = await Promise.all([
            api.get("/admin/stats"),
            api.get("/admin/users"),
            api.get("/admin/assessments")
        ]);

        loadingEl.classList.add("hidden");
        contentEl.classList.remove("hidden");

        document.getElementById("adminTotalUsers").textContent = String(stats.totals.users);
        document.getElementById("adminTotalBusinesses").textContent = String(stats.totals.businesses);
        document.getElementById("adminTotalAssessments").textContent = String(stats.totals.assessments);
        document.getElementById("adminAvgScore").textContent =
            stats.totals.averageScore !== null ? String(stats.totals.averageScore) : "—";

        renderRiskChart(stats.riskDistribution || {});

        const activityEl = document.getElementById("adminActivityList");
        const activity = stats.recentActivity || [];
        activityEl.innerHTML =
            activity.length === 0
                ? `<p class="neutral" style="font-size:13px;">No platform activity recorded yet.</p>`
                : activity
                      .map(
                          (item) => `
                <div class="notification-item">
                    <div class="notification-item-body">
                        <strong>${escapeHtml(item.type.toUpperCase())}</strong>
                        <p>${escapeHtml(item.summary)}</p>
                        <span class="notification-item-time">${formatDate(item.timestamp)}</span>
                    </div>
                </div>`
                      )
                      .join("");

        const usersBody = document.getElementById("adminUsersBody");
        usersBody.innerHTML = (usersRes.users || [])
            .map(
                (u) => `
            <tr>
                <td>${escapeHtml(u.fullName)}</td>
                <td>${escapeHtml(u.email)}</td>
                <td>${escapeHtml(u.businessName || "—")}</td>
                <td>${u.assessmentsCount}</td>
                <td>
                    <select class="role-select" data-uid="${escapeHtml(u.uid)}" style="padding:5px 8px;border:1px solid #cfd7e3;border-radius:6px;font-size:12px;">
                        <option value="msme" ${u.role === "msme" ? "selected" : ""}>msme</option>
                        <option value="lender" ${u.role === "lender" ? "selected" : ""}>lender</option>
                        <option value="admin" ${u.role === "admin" ? "selected" : ""}>admin</option>
                    </select>
                </td>
                <td>${formatDate(u.createdAt)}</td>
            </tr>`
            )
            .join("");

        usersBody.querySelectorAll(".role-select").forEach((sel) => {
            sel.addEventListener("change", async () => {
                try {
                    await api.patch(`/admin/users/${encodeURIComponent(sel.dataset.uid)}/role`, {
                        role: sel.value
                    });
                    showToast(`Updated role to ${sel.value}.`, "success");
                } catch (err) {
                    showToast(err.message, "error");
                }
            });
        });

        const asmBody = document.getElementById("adminAssessmentsBody");
        asmBody.innerHTML = (asmRes.assessments || [])
            .map(
                (a) => `
            <tr>
                <td><code>${escapeHtml(a.id)}</code></td>
                <td>${escapeHtml(a.businessName)}</td>
                <td><strong>${a.creditScore}</strong> / 900</td>
                <td><span class="badge ${riskBadge(a.riskCategory)}">${escapeHtml(a.riskCategory)}</span></td>
                <td>${
                    a.mlRiskPrediction
                        ? `${escapeHtml(a.mlRiskPrediction)} (${a.mlDefaultProbabilityPercent}%)`
                        : "N/A"
                }</td>
                <td>${formatDate(a.createdAt)}</td>
            </tr>`
            )
            .join("");
    } catch (err) {
        loadingEl.classList.add("hidden");
        alertEl.textContent = err.message;
        alertEl.className = "form-alert show error";
    }
}

init();
