const SCORING_CONFIG = require("../config/scoringConfig");

function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
}

function round(val, decimals = 2) {
    if (val === null || val === undefined || !Number.isFinite(val)) return null;
    const factor = 10 ** decimals;
    return Math.round(val * factor) / factor;
}

/**
 * Computes explainable financial indicators and weighted 300-900 credit score.
 * Missing fields are tracked explicitly and never silently turned into 0 to inflate scores.
 */
function calculateCreditScore(input, customConfig = SCORING_CONFIG) {
    const cfg = customConfig;
    const missingFields = [];

    const hasNum = (v) => v !== null && v !== undefined && Number.isFinite(Number(v));

    const annualRevenue = hasNum(input.annualRevenue) ? Number(input.annualRevenue) : null;
    const previousYearRevenue = hasNum(input.previousYearRevenue)
        ? Number(input.previousYearRevenue)
        : null;
    const netProfit = hasNum(input.netProfit) ? Number(input.netProfit) : null;
    const operatingProfit = hasNum(input.operatingProfit) ? Number(input.operatingProfit) : null;
    const currentAssets = hasNum(input.currentAssets) ? Number(input.currentAssets) : null;
    const totalAssets = hasNum(input.totalAssets) ? Number(input.totalAssets) : null;
    const currentLiabilities = hasNum(input.currentLiabilities)
        ? Number(input.currentLiabilities)
        : null;
    const totalLiabilities = hasNum(input.totalLiabilities)
        ? Number(input.totalLiabilities)
        : null;
    const outstandingDebt = hasNum(input.outstandingDebt) ? Number(input.outstandingDebt) : null;
    const annualDebtRepayment = hasNum(input.annualDebtRepayment)
        ? Number(input.annualDebtRepayment)
        : null;
    const operatingCashFlow = hasNum(input.operatingCashFlow)
        ? Number(input.operatingCashFlow)
        : null;
    const businessAgeYears = hasNum(input.businessAgeYears) ? Number(input.businessAgeYears) : null;
    const employeeCount = hasNum(input.employeeCount) ? Number(input.employeeCount) : null;
    const delayedPaymentsCount = hasNum(input.delayedPaymentsCount)
        ? Number(input.delayedPaymentsCount)
        : null;

    // 1. Current Ratio = Current Assets / Current Liabilities
    let currentRatio = null;
    if (currentAssets !== null && currentLiabilities !== null) {
        if (currentLiabilities === 0) {
            currentRatio = currentAssets > 0 ? 3.5 : 1.0;
        } else {
            currentRatio = currentAssets / currentLiabilities;
        }
    } else {
        missingFields.push("currentAssets/currentLiabilities");
    }

    // 2. Debt-to-Asset Ratio = Total Liabilities / Total Assets
    let debtToAssetRatio = null;
    if (totalLiabilities !== null && totalAssets !== null && totalAssets > 0) {
        debtToAssetRatio = totalLiabilities / totalAssets;
    } else {
        missingFields.push("totalAssets/totalLiabilities");
    }

    // 3. Debt-to-Equity Ratio = Total Liabilities / Equity (Total Assets - Total Liabilities)
    let debtToEquityRatio = null;
    let debtToEquityMeaningful = false;
    if (totalAssets !== null && totalLiabilities !== null) {
        const equity = totalAssets - totalLiabilities;
        if (equity > 0) {
            debtToEquityRatio = totalLiabilities / equity;
            debtToEquityMeaningful = true;
        } else {
            debtToEquityRatio = null;
            debtToEquityMeaningful = false;
        }
    }

    // 4. Net Profit Margin = Net Profit / Annual Revenue
    let netProfitMargin = null;
    if (netProfit !== null && annualRevenue !== null && annualRevenue > 0) {
        netProfitMargin = netProfit / annualRevenue;
    } else {
        missingFields.push("netProfit/annualRevenue");
    }

    let operatingProfitMargin = null;
    if (operatingProfit !== null && annualRevenue !== null && annualRevenue > 0) {
        operatingProfitMargin = operatingProfit / annualRevenue;
    }

    // 5. Revenue Growth = (Annual Revenue - Previous Year Revenue) / Previous Year Revenue
    let revenueGrowth = null;
    if (annualRevenue !== null && previousYearRevenue !== null && previousYearRevenue > 0) {
        revenueGrowth = (annualRevenue - previousYearRevenue) / previousYearRevenue;
    } else {
        missingFields.push("previousYearRevenue");
    }

    // 6. Cash Flow Performance (OCF margin & debt repayment coverage)
    let cashFlowMargin = null;
    let debtServiceCoverage = null;
    if (operatingCashFlow !== null && annualRevenue !== null && annualRevenue > 0) {
        cashFlowMargin = operatingCashFlow / annualRevenue;
    } else {
        missingFields.push("operatingCashFlow");
    }

    if (operatingCashFlow !== null && annualDebtRepayment !== null) {
        if (annualDebtRepayment === 0) {
            debtServiceCoverage = operatingCashFlow >= 0 ? 3.0 : 0.0;
        } else {
            debtServiceCoverage = operatingCashFlow / annualDebtRepayment;
        }
    }

    // 7. Factor Scoring (normalized 0.0 - 1.0)
    // A. Payment History & Repayment Performance
    let paymentSubScore = cfg.missingSubScore;
    if (input.repaymentHistory || input.creditHistoryStatus) {
        const repPart =
            cfg.repaymentScores[input.repaymentHistory] ?? cfg.missingSubScore;
        const histPart =
            cfg.creditHistoryScores[input.creditHistoryStatus] ?? cfg.missingSubScore;
        let delayPenalty = 0;
        if (delayedPaymentsCount !== null) {
            delayPenalty = clamp(delayedPaymentsCount * 0.08, 0, 0.45);
        }
        paymentSubScore = clamp(repPart * 0.65 + histPart * 0.35 - delayPenalty, 0.05, 1.0);
    } else {
        missingFields.push("repaymentHistory");
    }

    // B. Liquidity (Current Ratio: ideal >= 2.0, healthy >= 1.5, strained < 1.0)
    let liquiditySubScore = cfg.missingSubScore;
    if (currentRatio !== null) {
        if (currentRatio >= 2.0) liquiditySubScore = 0.95;
        else if (currentRatio >= 1.5) liquiditySubScore = 0.82;
        else if (currentRatio >= 1.2) liquiditySubScore = 0.68;
        else if (currentRatio >= 1.0) liquiditySubScore = 0.5;
        else if (currentRatio >= 0.7) liquiditySubScore = 0.3;
        else liquiditySubScore = 0.12;
    }

    // C. Leverage (Debt-to-Asset & Debt-to-Equity)
    let leverageSubScore = cfg.missingSubScore;
    if (debtToAssetRatio !== null) {
        let dtaScore;
        if (debtToAssetRatio <= 0.3) dtaScore = 0.96;
        else if (debtToAssetRatio <= 0.45) dtaScore = 0.82;
        else if (debtToAssetRatio <= 0.6) dtaScore = 0.64;
        else if (debtToAssetRatio <= 0.75) dtaScore = 0.42;
        else if (debtToAssetRatio <= 0.9) dtaScore = 0.24;
        else dtaScore = 0.1;

        let dteScore = 0.15;
        if (debtToEquityMeaningful && debtToEquityRatio !== null) {
            if (debtToEquityRatio <= 0.5) dteScore = 0.95;
            else if (debtToEquityRatio <= 1.0) dteScore = 0.8;
            else if (debtToEquityRatio <= 1.5) dteScore = 0.62;
            else if (debtToEquityRatio <= 2.5) dteScore = 0.38;
            else dteScore = 0.18;
        }
        leverageSubScore = dtaScore * 0.6 + dteScore * 0.4;
    }

    // D. Profitability (Net Profit Margin)
    let profitabilitySubScore = cfg.missingSubScore;
    if (netProfitMargin !== null) {
        if (netProfitMargin >= 0.2) profitabilitySubScore = 0.96;
        else if (netProfitMargin >= 0.12) profitabilitySubScore = 0.84;
        else if (netProfitMargin >= 0.06) profitabilitySubScore = 0.68;
        else if (netProfitMargin >= 0.02) profitabilitySubScore = 0.5;
        else if (netProfitMargin >= 0) profitabilitySubScore = 0.35;
        else profitabilitySubScore = 0.12;
    }

    // E. Cash Flow Performance (OCF margin + Debt Service Coverage)
    let cashFlowSubScore = cfg.missingSubScore;
    if (cashFlowMargin !== null || debtServiceCoverage !== null) {
        const marginPart =
            cashFlowMargin === null
                ? cfg.missingSubScore
                : cashFlowMargin >= 0.15
                ? 0.95
                : cashFlowMargin >= 0.08
                ? 0.8
                : cashFlowMargin >= 0.02
                ? 0.6
                : cashFlowMargin >= 0
                ? 0.4
                : 0.12;

        const dscrPart =
            debtServiceCoverage === null
                ? cfg.missingSubScore
                : debtServiceCoverage >= 2.0
                ? 0.95
                : debtServiceCoverage >= 1.35
                ? 0.8
                : debtServiceCoverage >= 1.0
                ? 0.58
                : debtServiceCoverage >= 0.6
                ? 0.32
                : 0.12;

        cashFlowSubScore = marginPart * 0.5 + dscrPart * 0.5;
    }

    // F. Growth & Business Stability (Revenue growth + business age + size)
    let growthSubScore = cfg.missingSubScore;
    if (revenueGrowth !== null || businessAgeYears !== null) {
        const revPart =
            revenueGrowth === null
                ? cfg.missingSubScore
                : revenueGrowth >= 0.2
                ? 0.95
                : revenueGrowth >= 0.1
                ? 0.82
                : revenueGrowth >= 0.02
                ? 0.66
                : revenueGrowth >= -0.05
                ? 0.45
                : 0.2;

        const agePart =
            businessAgeYears === null
                ? cfg.missingSubScore
                : businessAgeYears >= 7
                ? 0.95
                : businessAgeYears >= 4
                ? 0.8
                : businessAgeYears >= 2
                ? 0.62
                : 0.38;

        const sizePart =
            employeeCount === null
                ? cfg.missingSubScore
                : employeeCount >= 25
                ? 0.9
                : employeeCount >= 10
                ? 0.75
                : employeeCount >= 5
                ? 0.6
                : 0.45;

        growthSubScore = revPart * 0.5 + agePart * 0.35 + sizePart * 0.15;
    }

    const factorDefinitions = [
        {
            key: "paymentHistory",
            name: "Debt Repayment Performance",
            weight: cfg.weights.paymentHistory,
            subScore: paymentSubScore,
            description:
                delayedPaymentsCount !== null && delayedPaymentsCount > 0
                    ? `Repayment history '${input.repaymentHistory}' with ${delayedPaymentsCount} delayed payment(s).`
                    : `Repayment history '${input.repaymentHistory || "unreported"}' and credit record '${input.creditHistoryStatus || "unreported"}'.`
        },
        {
            key: "liquidity",
            name: "Liquidity (Current Ratio)",
            weight: cfg.weights.liquidity,
            subScore: liquiditySubScore,
            description:
                currentRatio !== null
                    ? `Current Ratio is ${round(currentRatio, 2)}x (benchmark >= 1.50x).`
                    : "Current assets or liabilities missing; conservative baseline applied."
        },
        {
            key: "leverage",
            name: "Leverage & Solvency",
            weight: cfg.weights.leverage,
            subScore: leverageSubScore,
            description:
                debtToAssetRatio !== null
                    ? `Debt-to-Asset is ${(debtToAssetRatio * 100).toFixed(1)}%${
                          debtToEquityMeaningful
                              ? ` and Debt-to-Equity is ${round(debtToEquityRatio, 2)}x.`
                              : " (negative or zero equity)."
                      }`
                    : "Asset or liability totals missing; conservative baseline applied."
        },
        {
            key: "profitability",
            name: "Profitability (Net Margin)",
            weight: cfg.weights.profitability,
            subScore: profitabilitySubScore,
            description:
                netProfitMargin !== null
                    ? `Net Profit Margin is ${(netProfitMargin * 100).toFixed(1)}%.`
                    : "Profit or revenue missing; conservative baseline applied."
        },
        {
            key: "cashFlow",
            name: "Cash Flow Performance",
            weight: cfg.weights.cashFlow,
            subScore: cashFlowSubScore,
            description:
                cashFlowMargin !== null
                    ? `Operating Cash Flow margin is ${(cashFlowMargin * 100).toFixed(1)}%${
                          debtServiceCoverage !== null
                              ? ` with ${round(debtServiceCoverage, 2)}x debt service coverage.`
                              : "."
                      }`
                    : "Operating cash flow missing; conservative baseline applied."
        },
        {
            key: "growthAndStability",
            name: "Revenue Growth & Stability",
            weight: cfg.weights.growthAndStability,
            subScore: growthSubScore,
            description:
                revenueGrowth !== null
                    ? `YoY Revenue Growth is ${(revenueGrowth * 100).toFixed(1)}% over ${
                          businessAgeYears ?? "N/A"
                      } operating years.`
                    : "Prior year revenue missing; conservative baseline applied."
        }
    ];

    const span = cfg.scoreMax - cfg.scoreMin;
    let weightedComposite = 0;

    const factorContributions = factorDefinitions.map((f) => {
        const weightedValue = f.subScore * f.weight;
        weightedComposite += weightedValue;
        const status =
            f.subScore >= 0.7 ? "positive" : f.subScore >= 0.48 ? "neutral" : "negative";
        return {
            key: f.key,
            name: f.name,
            weightPercent: Math.round(f.weight * 100),
            factorScoreOutOf100: Math.round(f.subScore * 100),
            pointsContributed: Math.round(weightedValue * span),
            status,
            description: f.description
        };
    });

    const creditScore = Math.round(
        clamp(cfg.scoreMin + weightedComposite * span, cfg.scoreMin, cfg.scoreMax)
    );

    let riskCategory = "High Risk";
    let scoreBandLabel = "Needs Improvement";
    if (creditScore >= cfg.riskThresholds.lowRiskMin) {
        riskCategory = "Low Risk";
        scoreBandLabel = creditScore >= 820 ? "Strong Credit Profile" : "Good Credit Profile";
    } else if (creditScore >= cfg.riskThresholds.moderateRiskMin) {
        riskCategory = "Moderate Risk";
        scoreBandLabel = "Fair to Moderate Credit Profile";
    }

    const positiveIndicators = factorContributions
        .filter((f) => f.status === "positive")
        .map((f) => `${f.name}: ${f.description}`);

    const negativeIndicators = factorContributions
        .filter((f) => f.status === "negative")
        .map((f) => `${f.name}: ${f.description}`);

    const trackedOptionalChecks = 6;
    const missingCount = Math.min(trackedOptionalChecks, missingFields.length);
    const dataCompleteness = Math.round(
        ((trackedOptionalChecks - missingCount) / trackedOptionalChecks) * 100
    );

    return {
        creditScore,
        scoreRange: { min: cfg.scoreMin, max: cfg.scoreMax },
        riskCategory,
        scoreBandLabel,
        modelVersion: cfg.modelVersion,
        methodologyNotice: cfg.methodologyNotice,
        dataCompleteness,
        missingFields,
        indicators: {
            currentRatio: round(currentRatio, 2),
            debtToAssetRatio: round(debtToAssetRatio, 3),
            debtToEquityRatio: debtToEquityMeaningful ? round(debtToEquityRatio, 2) : null,
            debtToEquityMeaningful,
            netProfitMargin: round(netProfitMargin, 4),
            operatingProfitMargin: round(operatingProfitMargin, 4),
            revenueGrowth: round(revenueGrowth, 4),
            cashFlowMargin: round(cashFlowMargin, 4),
            debtServiceCoverage: round(debtServiceCoverage, 2),
            outstandingDebtToRevenue:
                outstandingDebt !== null && annualRevenue > 0
                    ? round(outstandingDebt / annualRevenue, 2)
                    : null
        },
        factorContributions,
        positiveIndicators,
        negativeIndicators,
        factorsAffectingScore: factorContributions.map((f) => ({
            factor: f.name,
            impact: f.status,
            weightPercent: f.weightPercent,
            scoreOutOf100: f.factorScoreOutOf100,
            summary: f.description
        }))
    };
}

module.exports = {
    calculateCreditScore
};
