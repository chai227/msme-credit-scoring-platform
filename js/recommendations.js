import { requireAuth, formatDate, escapeHtml } from "./auth-guard.js";
import { api } from "./api.js";

let allRecommendations = [];

function renderList(priority = "all") {
    const listEl = document.getElementById("recsList");
    const items =
        priority === "all"
            ? allRecommendations
            : allRecommendations.filter((r) => r.priority === priority);

    if (items.length === 0) {
        listEl.innerHTML = `<p class="neutral" style="font-size:13px;">No recommendations match the selected priority filter.</p>`;
        return;
    }

    listEl.innerHTML = items
        .map(
            (r, idx) => `
        <div class="tip-item">
            <div class="tip-number">${String(idx + 1).padStart(2, "0")}</div>
            <div class="tip-content">
                <h3>${escapeHtml(r.title)}</h3>
                <p>${escapeHtml(r.description)}</p>
                <p style="margin-top:6px;font-size:12px;color:#123b70;font-weight:600;">
                    Observed ${escapeHtml(r.linkedIndicator)}: ${escapeHtml(r.indicatorValue)} · Target: ${escapeHtml(r.targetBenchmark)}
                </p>
            </div>
            <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;">
                <span class="badge ${
                    r.priority === "High"
                        ? "badge-danger"
                        : r.priority === "Medium"
                        ? "badge-warning"
                        : "badge-success"
                }">${escapeHtml(r.priority)} Priority</span>
                <span class="tip-tag">${escapeHtml(r.category)}</span>
            </div>
        </div>`
        )
        .join("");
}

async function init() {
    await requireAuth({ activeNav: "recommendations" });

    const loadingEl = document.getElementById("recsLoading");
    const emptyEl = document.getElementById("recsEmpty");
    const contentEl = document.getElementById("recsContent");
    const alertEl = document.getElementById("recsAlert");

    try {
        const data = await api.get("/recommendations");
        loadingEl.classList.add("hidden");

        if (!data.hasAssessment) {
            emptyEl.classList.remove("hidden");
            return;
        }

        contentEl.classList.remove("hidden");
        allRecommendations = data.recommendations || [];
        document.getElementById("recsHeading").textContent =
            `Action Plan for Score ${data.creditScore} / 900 (${data.riskCategory})`;
        document.getElementById("recsMeta").textContent =
            `Assessment ID: ${data.assessmentId} · Generated ${formatDate(data.generatedAt)}`;

        renderList("all");

        document.getElementById("priorityFilter").addEventListener("change", (e) => {
            renderList(e.target.value);
        });
    } catch (err) {
        loadingEl.classList.add("hidden");
        alertEl.textContent = err.message;
        alertEl.className = "form-alert show error";
    }
}

init();
