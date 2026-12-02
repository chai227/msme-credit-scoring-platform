import { requireAuth, formatDate, formatCurrencyINR, escapeHtml } from "./auth-guard.js";
import { api } from "./api.js";

function riskBadge(cat) {
    if (cat === "Low Risk") return "badge-success";
    if (cat === "Moderate Risk") return "badge-warning";
    return "badge-danger";
}

async function openDetailModal(assessmentId) {
    const modal = document.getElementById("detailModal");
    const body = document.getElementById("modalBody");
    const title = document.getElementById("modalTitle");

    modal.classList.add("open");
    title.textContent = `Assessment ${assessmentId}`;
    body.innerHTML = `<div class="loading-state"><span class="spinner"></span><span>Loading details...</span></div>`;

    try {
        const res = await api.get(`/history/${encodeURIComponent(assessmentId)}`);
        const a = res.assessment;
        const fin = a.financialSnapshot || {};
        const ind = a.indicators || {};

        body.innerHTML = `
            <div class="financial-grid" style="grid-template-columns:repeat(2,1fr);margin-bottom:18px;">
                <div class="financial-metric">
                    <span>Rule-Based Credit Score</span>
                    <strong>${a.creditScore} / 900 (${escapeHtml(a.riskCategory)})</strong>
                </div>
                <div class="financial-metric">
                    <span>ML Default Prediction</span>
                    <strong>${
                        a.mlPrediction?.available
                            ? `${a.mlPrediction.defaultProbabilityPercent}% (${escapeHtml(a.mlPrediction.riskPrediction)})`
                            : "Unavailable"
                    }</strong>
                </div>
                <div class="financial-metric">
                    <span>Annual Revenue</span>
                    <strong>${formatCurrencyINR(fin.annualRevenue)}</strong>
                </div>
                <div class="financial-metric">
                    <span>Net Profit</span>
                    <strong>${formatCurrencyINR(fin.netProfit)}</strong>
                </div>
                <div class="financial-metric">
                    <span>Current Ratio</span>
                    <strong>${ind.currentRatio ?? "N/A"}x</strong>
                </div>
                <div class="financial-metric">
                    <span>Debt-to-Asset Ratio</span>
                    <strong>${
                        ind.debtToAssetRatio !== null && ind.debtToAssetRatio !== undefined
                            ? (ind.debtToAssetRatio * 100).toFixed(1) + "%"
                            : "N/A"
                    }</strong>
                </div>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:10px;">
                <a href="credit-score.html?assessmentId=${encodeURIComponent(a.id)}" class="btn btn-primary btn-sm">
                    Open Full Breakdown
                </a>
            </div>
        `;
    } catch (err) {
        body.innerHTML = `<p class="negative">${escapeHtml(err.message)}</p>`;
    }
}

async function init() {
    await requireAuth({ activeNav: "history" });

    const loadingEl = document.getElementById("historyLoading");
    const emptyEl = document.getElementById("historyEmpty");
    const contentEl = document.getElementById("historyContent");
    const alertEl = document.getElementById("historyAlert");
    const tbody = document.getElementById("historyTableBody");

    const modal = document.getElementById("detailModal");
    document.getElementById("closeModalBtn").addEventListener("click", () => {
        modal.classList.remove("open");
    });
    modal.addEventListener("click", (e) => {
        if (e.target === modal) modal.classList.remove("open");
    });

    try {
        const res = await api.get("/history");
        loadingEl.classList.add("hidden");
        const list = res.assessments || [];

        if (list.length === 0) {
            emptyEl.classList.remove("hidden");
            return;
        }

        contentEl.classList.remove("hidden");

        tbody.innerHTML = list
            .map(
                (a) => `
            <tr>
                <td><code>${escapeHtml(a.id)}</code></td>
                <td>${formatDate(a.createdAt)}</td>
                <td>${escapeHtml(a.businessName)}</td>
                <td><strong>${a.creditScore}</strong> / 900</td>
                <td><span class="badge ${riskBadge(a.riskCategory)}">${escapeHtml(a.riskCategory)}</span></td>
                <td>${
                    a.mlRiskPrediction
                        ? `${escapeHtml(a.mlRiskPrediction)} (${a.mlDefaultProbabilityPercent}%)`
                        : "N/A"
                }</td>
                <td><span class="badge badge-info">${escapeHtml(a.status)}</span></td>
                <td>
                    <button type="button" class="btn btn-secondary btn-sm view-detail-btn" data-id="${escapeHtml(a.id)}">
                        Details
                    </button>
                </td>
            </tr>`
            )
            .join("");

        tbody.querySelectorAll(".view-detail-btn").forEach((btn) => {
            btn.addEventListener("click", () => openDetailModal(btn.dataset.id));
        });

        // Populate Compare dropdowns
        const leftSel = document.getElementById("compareLeft");
        const rightSel = document.getElementById("compareRight");
        const comparePanel = document.getElementById("comparePanel");

        if (list.length < 2) {
            comparePanel.querySelector(".filter-controls").innerHTML =
                `<p class="neutral" style="font-size:13px;">Submit at least two assessments to compare historical score changes.</p>`;
        } else {
            const optsHtml = list
                .map(
                    (a) =>
                        `<option value="${escapeHtml(a.id)}">${formatDate(a.createdAt)} · Score ${a.creditScore} (${escapeHtml(a.id)})</option>`
                )
                .join("");
            leftSel.innerHTML = optsHtml;
            rightSel.innerHTML = optsHtml;
            leftSel.selectedIndex = 1;
            rightSel.selectedIndex = 0;

            document.getElementById("runCompareBtn").addEventListener("click", async () => {
                const resEl = document.getElementById("compareResult");
                resEl.classList.remove("hidden");
                resEl.innerHTML = `<div class="loading-state"><span class="spinner"></span><span>Comparing...</span></div>`;
                try {
                    const cmp = await api.get(
                        `/history/compare?leftId=${encodeURIComponent(leftSel.value)}&rightId=${encodeURIComponent(rightSel.value)}`
                    );
                    const c = cmp.comparison;
                    const fmtDelta = (n, isCurrency = false) => {
                        const sign = n > 0 ? "+" : "";
                        return isCurrency
                            ? (n >= 0 ? "+" : "-") + formatCurrencyINR(Math.abs(n))
                            : `${sign}${n}`;
                    };
                    resEl.innerHTML = `
                        <div class="financial-metric">
                            <span>Score Change</span>
                            <strong class="${c.scoreDelta >= 0 ? "positive" : "negative"}">${fmtDelta(c.scoreDelta)} pts</strong>
                        </div>
                        <div class="financial-metric">
                            <span>Revenue Change</span>
                            <strong>${fmtDelta(c.revenueDelta, true)}</strong>
                        </div>
                        <div class="financial-metric">
                            <span>Net Profit Change</span>
                            <strong>${fmtDelta(c.profitDelta, true)}</strong>
                        </div>
                        <div class="financial-metric">
                            <span>Debt Change</span>
                            <strong>${fmtDelta(c.debtDelta, true)}</strong>
                        </div>
                    `;
                } catch (err) {
                    resEl.innerHTML = `<p class="negative">${escapeHtml(err.message)}</p>`;
                }
            });
        }
    } catch (err) {
        loadingEl.classList.add("hidden");
        alertEl.textContent = err.message;
        alertEl.className = "form-alert show error";
    }
}

init();
