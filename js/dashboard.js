import {
    requireAuth,
    formatCurrencyINR,
    formatDate,
    escapeHtml,
    updateNotificationBadges
} from "./auth-guard.js";
import { api } from "./api.js";

function getBadgeClass(riskCategory) {
    if (riskCategory === "Low Risk") return "badge-success";
    if (riskCategory === "Moderate Risk") return "badge-warning";
    return "badge-danger";
}

function renderScoreChart(history) {
    const canvas = document.getElementById("dashboardScoreChart");
    if (!canvas || typeof Chart === "undefined") return;

    const labels = history.map((h) => formatDate(h.date));
    const values = history.map((h) => h.creditScore);

    new Chart(canvas, {
        type: "line",
        data: {
            labels,
            datasets: [
                {
                    label: "Credit Score (300–900)",
                    data: values,
                    borderColor: "#123b70",
                    backgroundColor: "rgba(37, 99, 166, 0.12)",
                    fill: true,
                    tension: 0.3,
                    pointRadius: 5,
                    pointBackgroundColor: "#2563a6"
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: { min: 300, max: 900 }
            },
            plugins: {
                legend: { display: false }
            }
        }
    });
}

async function initDashboard() {
    await requireAuth({ activeNav: "dashboard" });

    const loadingEl = document.getElementById("dashboardLoading");
    const emptyEl = document.getElementById("dashboardEmptyState");
    const contentEl = document.getElementById("dashboardContent");
    const alertEl = document.getElementById("dashboardAlert");
    const welcomeEl = document.getElementById("welcomeText");

    try {
        const data = await api.get("/dashboard");
        loadingEl.classList.add("hidden");

        const displayEntity = data.business?.businessName || data.user?.fullName || "MSME Account";
        welcomeEl.textContent = `Welcome back, ${displayEntity}`;
        updateNotificationBadges(data.unreadNotificationsCount || 0);

        if (!data.hasAssessment || !data.latestAssessment) {
            emptyEl.classList.remove("hidden");
            return;
        }

        contentEl.classList.remove("hidden");
        const latest = data.latestAssessment;
        const fin = latest.financialSnapshot || {};

        // KPI Cards
        document.getElementById("kpiScore").textContent = String(latest.creditScore);
        const deltaEl = document.getElementById("kpiScoreDelta");
        if (data.scoreDelta !== null && data.scoreDelta !== undefined) {
            const sign = data.scoreDelta > 0 ? "+" : "";
            deltaEl.textContent = `${sign}${data.scoreDelta} pts vs previous`;
            deltaEl.className = `card-meta ${data.scoreDelta >= 0 ? "positive" : "negative"}`;
        } else {
            deltaEl.textContent = "First assessment recorded";
        }

        document.getElementById("kpiRisk").textContent = latest.riskCategory;
        document.getElementById("kpiAssessmentDate").textContent = `Assessed ${formatDate(latest.createdAt)}`;

        const ml = latest.mlPrediction;
        if (ml && ml.available) {
            document.getElementById("kpiMlProb").textContent = `${ml.defaultProbabilityPercent}%`;
            document.getElementById("kpiMlLabel").textContent = ml.riskPrediction;
            document.getElementById("kpiMlLabel").className = `card-meta ${
                ml.defaultProbability < 0.25
                    ? "positive"
                    : ml.defaultProbability < 0.55
                    ? "warning"
                    : "negative"
            }`;
        } else {
            document.getElementById("kpiMlProb").textContent = "Unavailable";
            document.getElementById("kpiMlLabel").textContent = "Start ML service for prediction";
        }

        document.getElementById("kpiCount").textContent = String(data.completedAssessmentsCount);
        document.getElementById("kpiBusinessStatus").textContent = data.business
            ? `Profile ${data.business.profileCompletion}% complete`
            : "Business profile incomplete";

        // Score Panel
        document.getElementById("panelScoreValue").textContent = String(latest.creditScore);
        document.getElementById("circleScore").textContent = String(latest.creditScore);
        const badge = document.getElementById("panelRiskBadge");
        badge.textContent = latest.riskCategory;
        badge.className = `badge ${getBadgeClass(latest.riskCategory)}`;
        document.getElementById("panelScoreSummary").textContent =
            `${latest.scoreBandLabel}. Based on ${latest.dataCompleteness}% financial disclosure completeness (${latest.modelVersion}).`;

        // Financial Grid
        document.getElementById("finRevenue").textContent = formatCurrencyINR(fin.annualRevenue);
        document.getElementById("finProfit").textContent = formatCurrencyINR(fin.netProfit);
        document.getElementById("finLiabilities").textContent = formatCurrencyINR(fin.totalLiabilities);
        document.getElementById("finCashFlow").textContent = formatCurrencyINR(fin.operatingCashFlow);

        // Score Trend Chart
        renderScoreChart(data.creditScoreHistory || []);

        // Recommendations
        const recsEl = document.getElementById("dashboardRecommendationsList");
        const recs = data.latestRecommendations || [];
        if (recs.length === 0) {
            recsEl.innerHTML = `<p class="neutral" style="font-size:13px;">No recommendations generated yet.</p>`;
        } else {
            recsEl.innerHTML = recs
                .map(
                    (rec) => `
                    <div class="action-card" style="cursor:default;">
                        <div>
                            <strong>${escapeHtml(rec.title)}</strong>
                            <span>${escapeHtml(rec.category)} · ${escapeHtml(rec.indicatorValue)} (Target: ${escapeHtml(rec.targetBenchmark)})</span>
                        </div>
                        <span class="badge ${
                            rec.priority === "High"
                                ? "badge-danger"
                                : rec.priority === "Medium"
                                ? "badge-warning"
                                : "badge-success"
                        }">${escapeHtml(rec.priority)}</span>
                    </div>`
                )
                .join("");
        }

        // Notifications
        const notifEl = document.getElementById("dashboardNotificationsList");
        const notifs = data.recentNotifications || [];
        if (notifs.length === 0) {
            notifEl.innerHTML = `<p class="neutral" style="font-size:13px;">No recent notifications.</p>`;
        } else {
            notifEl.innerHTML = notifs
                .map(
                    (n) => `
                    <div class="notification-item ${n.read ? "" : "unread"}">
                        <div class="notification-item-body">
                            <strong>${escapeHtml(n.title)}</strong>
                            <p>${escapeHtml(n.message)}</p>
                            <span class="notification-item-time">${formatDate(n.createdAt)}</span>
                        </div>
                        <span class="badge ${n.read ? "badge-neutral" : "badge-info"}">${
                        n.read ? "Read" : "New"
                    }</span>
                    </div>`
                )
                .join("");
        }
    } catch (err) {
        loadingEl.classList.add("hidden");
        alertEl.textContent = err.message || "Failed to load dashboard data.";
        alertEl.className = "form-alert show error";
    }
}

initDashboard();
