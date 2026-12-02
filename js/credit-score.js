import { requireAuth, formatDate, escapeHtml } from "./auth-guard.js";
import { api } from "./api.js";

function renderGauge(score, riskCategory) {
    const gaugeProgress = document.getElementById("gaugeProgress");
    const circumference = 298.45;
    const clamped = Math.max(300, Math.min(900, score));
    const progress = (clamped - 300) / 600;
    const offset = circumference * (1 - progress);

    gaugeProgress.style.strokeDasharray = String(circumference);
    gaugeProgress.style.strokeDashoffset = String(offset);

    let color = "#b91c1c";
    if (riskCategory === "Low Risk") color = "#16804b";
    else if (riskCategory === "Moderate Risk") color = "#d97706";

    gaugeProgress.style.stroke = color;
    document.getElementById("scoreStatusDot").style.backgroundColor = color;
}

function renderList(containerId, items, emptyText, badgeClass) {
    const el = document.getElementById(containerId);
    if (!items || items.length === 0) {
        el.innerHTML = `<p class="neutral" style="font-size:13px;">${escapeHtml(emptyText)}</p>`;
        return;
    }
    el.innerHTML = items
        .map(
            (text) => `
        <div class="action-card" style="cursor:default;">
            <span style="font-size:13px;color:#172033;">${escapeHtml(text)}</span>
            <span class="badge ${badgeClass}">${badgeClass === "badge-success" ? "Strength" : "Attention"}</span>
        </div>`
        )
        .join("");
}

async function loadScorePage() {
    const loadingEl = document.getElementById("scoreLoading");
    const emptyEl = document.getElementById("scoreEmptyState");
    const contentEl = document.getElementById("scoreContent");
    const alertEl = document.getElementById("scoreAlert");

    loadingEl.classList.remove("hidden");
    emptyEl.classList.add("hidden");
    contentEl.classList.add("hidden");

    const params = new URLSearchParams(window.location.search);
    const assessmentId = params.get("assessmentId");
    const query = assessmentId ? `?assessmentId=${encodeURIComponent(assessmentId)}` : "";

    try {
        const res = await api.get(`/credit/latest${query}`);
        loadingEl.classList.add("hidden");

        if (!res.hasAssessment || !res.assessment) {
            emptyEl.classList.remove("hidden");
            return;
        }

        contentEl.classList.remove("hidden");
        const a = res.assessment;
        const ind = a.indicators || {};

        document.getElementById("scoreEntityHeading").textContent = `${a.businessName} — Credit Score Report`;
        document.getElementById("modelVersionPill").textContent = a.modelVersion || "rule-engine-v1";
        document.getElementById("creditScoreValue").textContent = String(a.creditScore);
        document.getElementById("scoreBandLabel").textContent = `${a.riskCategory} · ${a.scoreBandLabel}`;
        document.getElementById("scoreDescription").textContent =
            `Data completeness: ${a.dataCompleteness}%.` +
            (res.previousScore !== null && res.previousScore !== undefined
                ? ` Previous score was ${res.previousScore}.`
                : "");

        renderGauge(a.creditScore, a.riskCategory);

        document.getElementById("indCurrentRatio").textContent =
            ind.currentRatio !== null && ind.currentRatio !== undefined ? `${ind.currentRatio}x` : "N/A";
        document.getElementById("indDebtToAsset").textContent =
            ind.debtToAssetRatio !== null && ind.debtToAssetRatio !== undefined
                ? `${(ind.debtToAssetRatio * 100).toFixed(1)}%`
                : "N/A";
        document.getElementById("indDebtToEquity").textContent =
            ind.debtToEquityMeaningful && ind.debtToEquityRatio !== null
                ? `${ind.debtToEquityRatio}x`
                : "Negative/Zero Equity";
        document.getElementById("indNetMargin").textContent =
            ind.netProfitMargin !== null && ind.netProfitMargin !== undefined
                ? `${(ind.netProfitMargin * 100).toFixed(1)}%`
                : "N/A";
        document.getElementById("indRevGrowth").textContent =
            ind.revenueGrowth !== null && ind.revenueGrowth !== undefined
                ? `${(ind.revenueGrowth * 100).toFixed(1)}%`
                : "N/A";
        document.getElementById("indDscr").textContent =
            ind.debtServiceCoverage !== null && ind.debtServiceCoverage !== undefined
                ? `${ind.debtServiceCoverage}x`
                : "N/A";

        document.getElementById("assessmentIdLabel").textContent = a.id;
        document.getElementById("lastUpdatedLabel").textContent = formatDate(a.createdAt);

        // ML Prediction Section
        const ml = a.mlPrediction;
        const mlBadge = document.getElementById("mlStatusBadge");
        const driversWrap = document.getElementById("mlDriversWrap");
        if (ml && ml.available) {
            mlBadge.textContent = ml.riskPrediction;
            mlBadge.className = `badge ${
                ml.defaultProbability < 0.25
                    ? "badge-success"
                    : ml.defaultProbability < 0.55
                    ? "badge-warning"
                    : "badge-danger"
            }`;
            document.getElementById("mlProbValue").textContent = `${ml.defaultProbabilityPercent}%`;
            document.getElementById("mlRiskClass").textContent = ml.riskPrediction;
            document.getElementById("mlModelName").textContent = `${ml.modelName} (${ml.modelVersion})`;
            document.getElementById("mlNoticeText").textContent =
                `${ml.calibrationNote || ""} ${ml.datasetNotice || ""}`.trim();

            if (ml.topRiskDrivers && ml.topRiskDrivers.length > 0) {
                driversWrap.innerHTML = `<p style="font-size:12px;font-weight:700;color:#687386;margin-bottom:6px;">Key ML Risk Signals:</p>
                <div style="display:flex;flex-wrap:wrap;gap:8px;">
                    ${ml.topRiskDrivers
                        .map((d) => `<span class="badge badge-neutral">${escapeHtml(d)}</span>`)
                        .join("")}
                </div>`;
            } else {
                driversWrap.innerHTML = "";
            }
        } else {
            mlBadge.textContent = "Service Offline";
            mlBadge.className = "badge badge-neutral";
            document.getElementById("mlProbValue").textContent = "Unavailable";
            document.getElementById("mlRiskClass").textContent = "Not Computed";
            document.getElementById("mlModelName").textContent = "ML service offline";
            document.getElementById("mlNoticeText").textContent =
                ml?.reason || "Python ML prediction service was unreachable during this assessment.";
            driversWrap.innerHTML = "";
        }

        // Factor Contributions
        const factorGrid = document.getElementById("factorGrid");
        const colors = ["green", "blue", "purple", "orange", "blue", "green"];
        factorGrid.innerHTML = (a.factorContributions || [])
            .map((f, idx) => {
                const statusClass =
                    f.status === "positive" ? "good" : f.status === "neutral" ? "average" : "poor";
                const statusLabel =
                    f.status === "positive"
                        ? "Positive indicator"
                        : f.status === "neutral"
                        ? "Moderate / Monitor"
                        : "Negative indicator";
                return `
                    <div class="card factor-card">
                        <div>
                            <div class="factor-top">
                                <div class="factor-icon ${colors[idx % colors.length]}">${f.factorScoreOutOf100}</div>
                                <span class="factor-weight">${f.weightPercent}% weight · +${f.pointsContributed} pts</span>
                            </div>
                            <h3>${escapeHtml(f.name)}</h3>
                            <p>${escapeHtml(f.description)}</p>
                        </div>
                        <div class="factor-status ${statusClass}">
                            <span class="dot"></span> ${statusLabel}
                        </div>
                    </div>
                `;
            })
            .join("");

        renderList(
            "positiveIndicatorsList",
            a.positiveIndicators,
            "No strong positive indicators recorded in this assessment.",
            "badge-success"
        );
        renderList(
            "negativeIndicatorsList",
            a.negativeIndicators,
            "No critical negative indicators flagged.",
            "badge-danger"
        );

        const recsEl = document.getElementById("scoreRecommendationsList");
        const recs = res.recommendations || [];
        if (recs.length === 0) {
            recsEl.innerHTML = `<p class="neutral" style="font-size:13px;">No recommendations available.</p>`;
        } else {
            recsEl.innerHTML = recs
                .map(
                    (r, i) => `
                <div class="tip-item">
                    <div class="tip-number">${String(i + 1).padStart(2, "0")}</div>
                    <div class="tip-content">
                        <h3>${escapeHtml(r.title)}</h3>
                        <p>${escapeHtml(r.description)}</p>
                    </div>
                    <span class="tip-tag">${escapeHtml(r.category)} · ${escapeHtml(r.priority)}</span>
                </div>`
                )
                .join("");
        }
    } catch (err) {
        loadingEl.classList.add("hidden");
        alertEl.textContent = err.message;
        alertEl.className = "form-alert show error";
    }
}

async function init() {
    await requireAuth({ activeNav: "score" });
    await loadScorePage();
    document.getElementById("refreshScoreBtn")?.addEventListener("click", loadScorePage);
}

init();
