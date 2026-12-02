import { requireAuth, formatDate, escapeHtml } from "./auth-guard.js";
import { api } from "./api.js";

const chartInstances = {};

function renderOrReplaceChart(id, config) {
    if (chartInstances[id]) {
        chartInstances[id].destroy();
    }
    const canvas = document.getElementById(id);
    if (!canvas || typeof Chart === "undefined") return;
    chartInstances[id] = new Chart(canvas, config);
}

async function loadAnalytics(range = "all") {
    const loadingEl = document.getElementById("analyticsLoading");
    const emptyEl = document.getElementById("analyticsEmpty");
    const contentEl = document.getElementById("analyticsContent");
    const alertEl = document.getElementById("analyticsAlert");
    const countNote = document.getElementById("analyticsCountNote");

    loadingEl.classList.remove("hidden");
    emptyEl.classList.add("hidden");
    contentEl.classList.add("hidden");
    alertEl.className = "form-alert";

    try {
        const data = await api.get(`/analytics?range=${encodeURIComponent(range)}`);
        loadingEl.classList.add("hidden");
        countNote.textContent = `(${data.totalAssessments || 0} assessment(s) in range)`;

        if (!data.hasData || !data.trends || data.trends.length === 0) {
            emptyEl.classList.remove("hidden");
            return;
        }

        contentEl.classList.remove("hidden");
        const labels = data.trends.map((t) => formatDate(t.date));

        renderOrReplaceChart("revenueProfitChart", {
            type: "line",
            data: {
                labels,
                datasets: [
                    {
                        label: "Annual Revenue (₹)",
                        data: data.trends.map((t) => t.annualRevenue),
                        borderColor: "#123b70",
                        backgroundColor: "rgba(18, 59, 112, 0.1)",
                        fill: true,
                        tension: 0.25
                    },
                    {
                        label: "Net Profit (₹)",
                        data: data.trends.map((t) => t.netProfit),
                        borderColor: "#16804b",
                        backgroundColor: "rgba(22, 128, 75, 0.1)",
                        fill: true,
                        tension: 0.25
                    }
                ]
            },
            options: { responsive: true, maintainAspectRatio: false }
        });

        renderOrReplaceChart("debtCashflowChart", {
            type: "bar",
            data: {
                labels,
                datasets: [
                    {
                        label: "Outstanding Debt (₹)",
                        data: data.trends.map((t) => t.outstandingDebt),
                        backgroundColor: "#d97706"
                    },
                    {
                        label: "Operating Cash Flow (₹)",
                        data: data.trends.map((t) => t.operatingCashFlow),
                        backgroundColor: "#2563a6"
                    }
                ]
            },
            options: { responsive: true, maintainAspectRatio: false }
        });

        renderOrReplaceChart("scoreTrendChart", {
            type: "line",
            data: {
                labels,
                datasets: [
                    {
                        label: "Credit Score",
                        data: data.trends.map((t) => t.creditScore),
                        borderColor: "#5146e5",
                        backgroundColor: "rgba(81, 70, 229, 0.12)",
                        fill: true,
                        tension: 0.25,
                        pointRadius: 5
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: { y: { min: 300, max: 900 } }
            }
        });

        const factors = data.factorContributions || [];
        renderOrReplaceChart("ratiosBarChart", {
            type: "bar",
            data: {
                labels: factors.map((f) => f.name),
                datasets: [
                    {
                        label: "Factor Score (/100)",
                        data: factors.map((f) => f.factorScoreOutOf100),
                        backgroundColor: factors.map((f) =>
                            f.status === "positive"
                                ? "#16804b"
                                : f.status === "neutral"
                                ? "#d97706"
                                : "#b91c1c"
                        )
                    }
                ]
            },
            options: {
                indexAxis: "y",
                responsive: true,
                maintainAspectRatio: false,
                scales: { x: { min: 0, max: 100 } }
            }
        });

        const dist = data.riskDistribution || {};
        renderOrReplaceChart("riskDistChart", {
            type: "doughnut",
            data: {
                labels: ["Low Risk", "Moderate Risk", "High Risk"],
                datasets: [
                    {
                        data: [
                            dist["Low Risk"] || 0,
                            dist["Moderate Risk"] || 0,
                            dist["High Risk"] || 0
                        ],
                        backgroundColor: ["#16804b", "#d97706", "#b91c1c"]
                    }
                ]
            },
            options: { responsive: true, maintainAspectRatio: false }
        });

        const ind = data.latestIndicators || {};
        const ratioCards = [
            ["Current Ratio", ind.currentRatio !== null ? `${ind.currentRatio}x` : "N/A"],
            [
                "Debt-to-Asset",
                ind.debtToAssetRatio !== null ? `${(ind.debtToAssetRatio * 100).toFixed(1)}%` : "N/A"
            ],
            [
                "Debt-to-Equity",
                ind.debtToEquityMeaningful && ind.debtToEquityRatio !== null
                    ? `${ind.debtToEquityRatio}x`
                    : "N/A (Neg/Zero Equity)"
            ],
            [
                "Net Profit Margin",
                ind.netProfitMargin !== null ? `${(ind.netProfitMargin * 100).toFixed(1)}%` : "N/A"
            ],
            [
                "Revenue Growth YoY",
                ind.revenueGrowth !== null ? `${(ind.revenueGrowth * 100).toFixed(1)}%` : "N/A"
            ],
            [
                "Debt Service Coverage",
                ind.debtServiceCoverage !== null ? `${ind.debtServiceCoverage}x` : "N/A"
            ]
        ];

        document.getElementById("ratioSnapshotGrid").innerHTML = ratioCards
            .map(
                ([label, val]) => `
            <div class="financial-metric">
                <span>${escapeHtml(label)}</span>
                <strong>${escapeHtml(val)}</strong>
            </div>`
            )
            .join("");
    } catch (err) {
        loadingEl.classList.add("hidden");
        alertEl.textContent = err.message;
        alertEl.className = "form-alert show error";
    }
}

async function init() {
    await requireAuth({ activeNav: "analytics" });
    const filterEl = document.getElementById("dateRangeFilter");
    filterEl.addEventListener("change", () => loadAnalytics(filterEl.value));
    await loadAnalytics(filterEl.value);
}

init();
