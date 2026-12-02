const DEFAULT_ML_URL = "http://127.0.0.1:8000";

function getMlBaseUrl() {
    return (process.env.ML_SERVICE_URL || DEFAULT_ML_URL).replace(/\/+$/, "");
}

/**
 * Calls the Python FastAPI ML service to obtain an independent default-risk prediction.
 * Never fabricates ML probabilities when the ML service is unavailable.
 */
async function predictDefaultRisk(financialPayload, indicators) {
    const baseUrl = getMlBaseUrl();
    const timeoutMs = Number(process.env.ML_TIMEOUT_MS || 5000);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const requestBody = {
        annual_revenue: financialPayload.annualRevenue,
        previous_year_revenue: financialPayload.previousYearRevenue,
        net_profit: financialPayload.netProfit,
        operating_profit: financialPayload.operatingProfit,
        current_assets: financialPayload.currentAssets,
        total_assets: financialPayload.totalAssets,
        current_liabilities: financialPayload.currentLiabilities,
        total_liabilities: financialPayload.totalLiabilities,
        outstanding_debt: financialPayload.outstandingDebt,
        annual_debt_repayment: financialPayload.annualDebtRepayment,
        operating_cash_flow: financialPayload.operatingCashFlow,
        business_age_years: financialPayload.businessAgeYears,
        employee_count: financialPayload.employeeCount,
        delayed_payments_count: financialPayload.delayedPaymentsCount ?? 0,
        repayment_history: financialPayload.repaymentHistory,
        credit_history_status: financialPayload.creditHistoryStatus,
        industry: financialPayload.industry,
        current_ratio: indicators.currentRatio,
        debt_to_asset_ratio: indicators.debtToAssetRatio,
        net_profit_margin: indicators.netProfitMargin
    };

    try {
        const res = await fetch(`${baseUrl}/predict`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(requestBody),
            signal: controller.signal
        });

        clearTimeout(timer);

        if (!res.ok) {
            const text = await res.text();
            return {
                available: false,
                reason: `ML service returned HTTP ${res.status}: ${text}`,
                defaultProbability: null,
                riskPrediction: null,
                modelName: null,
                modelVersion: null
            };
        }

        const data = await res.json();
        return {
            available: true,
            defaultProbability: data.default_probability,
            defaultProbabilityPercent: data.default_probability_percent,
            riskPrediction: data.risk_label,
            predictedClass: data.predicted_default_flag,
            modelName: data.model_name,
            modelVersion: data.model_version,
            calibrationNote: data.calibration_note,
            topRiskDrivers: data.top_risk_drivers || [],
            datasetNotice: data.dataset_notice
        };
    } catch (err) {
        clearTimeout(timer);
        return {
            available: false,
            reason:
                err.name === "AbortError"
                    ? `ML service timed out after ${timeoutMs}ms.`
                    : `ML service unreachable at ${baseUrl}: ${err.message}`,
            defaultProbability: null,
            riskPrediction: null,
            modelName: null,
            modelVersion: null
        };
    }
}

async function getMlServiceHealth() {
    const baseUrl = getMlBaseUrl();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
        const res = await fetch(`${baseUrl}/health`, { signal: controller.signal });
        clearTimeout(timer);
        if (!res.ok) return { available: false, status: res.status };
        const data = await res.json();
        return { available: true, ...data };
    } catch (err) {
        clearTimeout(timer);
        return { available: false, error: err.message };
    }
}

module.exports = {
    predictDefaultRisk,
    getMlServiceHealth
};
