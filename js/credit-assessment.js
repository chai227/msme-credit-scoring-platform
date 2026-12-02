import { requireAuth, showToast } from "./auth-guard.js";
import { api } from "./api.js";

function readNumOrNull(id) {
    const raw = document.getElementById(id)?.value.trim();
    if (raw === undefined || raw === "") return null;
    return Number(raw);
}

function validateClientPayload(payload) {
    const errors = [];
    const required = [
        ["annualRevenue", "Annual revenue"],
        ["previousYearRevenue", "Previous year's revenue"],
        ["netProfit", "Net profit"],
        ["operatingProfit", "Operating profit"],
        ["currentAssets", "Current assets"],
        ["totalAssets", "Total assets"],
        ["currentLiabilities", "Current liabilities"],
        ["totalLiabilities", "Total liabilities"],
        ["outstandingDebt", "Outstanding debt"],
        ["annualDebtRepayment", "Annual debt repayment"],
        ["operatingCashFlow", "Operating cash flow"],
        ["businessAgeYears", "Business age"],
        ["employeeCount", "Employee count"]
    ];

    for (const [key, label] of required) {
        if (payload[key] === null || Number.isNaN(payload[key])) {
            errors.push(`${label} is required.`);
        }
    }

    if (payload.annualRevenue !== null && payload.annualRevenue < 0)
        errors.push("Annual revenue cannot be negative.");
    if (payload.previousYearRevenue !== null && payload.previousYearRevenue < 0)
        errors.push("Previous year revenue cannot be negative.");
    if (payload.currentAssets !== null && payload.currentAssets < 0)
        errors.push("Current assets cannot be negative.");
    if (payload.totalAssets !== null && payload.totalAssets <= 0)
        errors.push("Total assets must be greater than zero.");
    if (payload.currentLiabilities !== null && payload.currentLiabilities < 0)
        errors.push("Current liabilities cannot be negative.");
    if (payload.totalLiabilities !== null && payload.totalLiabilities < 0)
        errors.push("Total liabilities cannot be negative.");
    if (payload.outstandingDebt !== null && payload.outstandingDebt < 0)
        errors.push("Outstanding debt cannot be negative.");
    if (payload.annualDebtRepayment !== null && payload.annualDebtRepayment < 0)
        errors.push("Annual debt repayment cannot be negative.");
    if (payload.employeeCount !== null && payload.employeeCount < 1)
        errors.push("Employee count must be at least 1.");

    if (
        payload.currentAssets !== null &&
        payload.totalAssets !== null &&
        payload.currentAssets > payload.totalAssets
    ) {
        errors.push("Current assets cannot exceed total assets.");
    }

    if (
        payload.currentLiabilities !== null &&
        payload.totalLiabilities !== null &&
        payload.currentLiabilities > payload.totalLiabilities
    ) {
        errors.push("Current liabilities cannot exceed total liabilities.");
    }

    if (
        payload.outstandingDebt !== null &&
        payload.totalLiabilities !== null &&
        payload.outstandingDebt > payload.totalLiabilities
    ) {
        errors.push("Outstanding debt cannot exceed total liabilities.");
    }

    if (!payload.repaymentHistory) errors.push("Repayment history is required.");
    if (!payload.creditHistoryStatus) errors.push("Credit history standing is required.");
    if (!payload.industry) errors.push("Industry is required.");

    return errors;
}

async function initCreditAssessment() {
    await requireAuth({ activeNav: "assessment" });

    // Pre-fill business age, industry, and employee count from saved business profile if available
    try {
        const biz = await api.get("/business");
        if (biz.exists && biz.business) {
            if (biz.business.industry) {
                document.getElementById("industry").value = biz.business.industry;
            }
            if (biz.business.employeeCount) {
                document.getElementById("employeeCount").value = String(biz.business.employeeCount);
            }
            if (biz.business.establishmentYear) {
                const age = Math.max(0, new Date().getFullYear() - Number(biz.business.establishmentYear));
                document.getElementById("businessAgeYears").value = String(age);
            }
        }
    } catch (_ignored) {}

    const form = document.getElementById("creditAssessmentForm");
    const alertEl = document.getElementById("assessmentAlert");
    const submitBtn = document.getElementById("submitAssessmentBtn");

    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        alertEl.className = "form-alert";

        const payload = {
            annualRevenue: readNumOrNull("annualRevenue"),
            previousYearRevenue: readNumOrNull("previousYearRevenue"),
            monthlyRevenue: readNumOrNull("monthlyRevenue"),
            netProfit: readNumOrNull("netProfit"),
            operatingProfit: readNumOrNull("operatingProfit"),
            currentAssets: readNumOrNull("currentAssets"),
            totalAssets: readNumOrNull("totalAssets"),
            currentLiabilities: readNumOrNull("currentLiabilities"),
            totalLiabilities: readNumOrNull("totalLiabilities"),
            existingLoansCount: readNumOrNull("existingLoansCount"),
            outstandingDebt: readNumOrNull("outstandingDebt"),
            annualDebtRepayment: readNumOrNull("annualDebtRepayment"),
            operatingCashFlow: readNumOrNull("operatingCashFlow"),
            monthlyCashFlow: readNumOrNull("monthlyCashFlow"),
            requestedLoanAmount: readNumOrNull("requestedLoanAmount"),
            repaymentHistory: document.getElementById("repaymentHistory").value,
            delayedPaymentsCount: readNumOrNull("delayedPaymentsCount"),
            creditHistoryStatus: document.getElementById("creditHistoryStatus").value,
            businessAgeYears: readNumOrNull("businessAgeYears"),
            industry: document.getElementById("industry").value,
            employeeCount: readNumOrNull("employeeCount"),
            existingCreditObligations: document.getElementById("existingCreditObligations").value.trim()
        };

        const errors = validateClientPayload(payload);
        if (errors.length > 0) {
            alertEl.textContent = errors.join(" ");
            alertEl.className = "form-alert show error";
            alertEl.scrollIntoView({ behavior: "smooth", block: "center" });
            return;
        }

        submitBtn.disabled = true;
        submitBtn.textContent = "Evaluating Score & ML Risk...";

        try {
            const result = await api.post("/assessments", payload);
            showToast(`Assessment complete! Score: ${result.scoring.creditScore} / 900`, "success");
            window.location.href = `credit-score.html?assessmentId=${encodeURIComponent(
                result.assessment.id
            )}`;
        } catch (err) {
            const msg = Array.isArray(err.details) ? err.details.join(" ") : err.message;
            alertEl.textContent = msg;
            alertEl.className = "form-alert show error";
            submitBtn.disabled = false;
            submitBtn.textContent = "Submit & Calculate Credit Score";
        }
    });
}

initCreditAssessment();
