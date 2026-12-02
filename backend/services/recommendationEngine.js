/**
 * Generates personalized, explainable recommendations strictly derived
 * from actual submitted financial indicators and scoring results.
 */

function generateRecommendations(scoringResult, financialData) {
    const recommendations = [];
    const ind = scoringResult.indicators || {};
    const missing = scoringResult.missingFields || [];

    // 1. Liquidity (Current Ratio)
    if (ind.currentRatio !== null && ind.currentRatio < 1.2) {
        recommendations.push({
            category: "Liquidity",
            priority: ind.currentRatio < 1.0 ? "High" : "Medium",
            title: "Strengthen short-term working capital liquidity",
            description: `Your Current Ratio is ${ind.currentRatio}x (below the 1.50x healthy benchmark). Accelerate receivables collection, optimize inventory turnover, or refinance short-term payables into longer-tenure obligations.`,
            linkedIndicator: "currentRatio",
            indicatorValue: `${ind.currentRatio}x`,
            targetBenchmark: ">= 1.50x"
        });
    } else if (ind.currentRatio !== null && ind.currentRatio >= 1.5) {
        recommendations.push({
            category: "Liquidity",
            priority: "Low",
            title: "Maintain healthy liquidity buffer",
            description: `Your Current Ratio of ${ind.currentRatio}x exceeds the 1.50x benchmark. Keep monitoring accounts receivable aging to preserve working capital resilience.`,
            linkedIndicator: "currentRatio",
            indicatorValue: `${ind.currentRatio}x`,
            targetBenchmark: ">= 1.50x"
        });
    }

    // 2. Leverage & Debt Management
    if (ind.debtToAssetRatio !== null && ind.debtToAssetRatio > 0.6) {
        recommendations.push({
            category: "Debt Management",
            priority: ind.debtToAssetRatio > 0.75 ? "High" : "Medium",
            title: "Reduce leverage and total debt burden",
            description: `Your Debt-to-Asset Ratio is ${(ind.debtToAssetRatio * 100).toFixed(1)}% (above the 60% threshold). Prioritize retiring high-cost debt and avoid taking new non-productive liabilities until equity builds up.`,
            linkedIndicator: "debtToAssetRatio",
            indicatorValue: `${(ind.debtToAssetRatio * 100).toFixed(1)}%`,
            targetBenchmark: "<= 50%"
        });
    }

    if (ind.debtToEquityMeaningful && ind.debtToEquityRatio !== null && ind.debtToEquityRatio > 1.8) {
        recommendations.push({
            category: "Capital Structure",
            priority: "Medium",
            title: "Rebalance debt-to-equity structure",
            description: `Your Debt-to-Equity Ratio stands at ${ind.debtToEquityRatio}x. Retaining earnings or injecting equity capital will lower solvency risk and improve lender confidence.`,
            linkedIndicator: "debtToEquityRatio",
            indicatorValue: `${ind.debtToEquityRatio}x`,
            targetBenchmark: "<= 1.50x"
        });
    } else if (ind.debtToEquityMeaningful === false && financialData.totalAssets !== null) {
        recommendations.push({
            category: "Capital Structure",
            priority: "High",
            title: "Address negative or zero net equity",
            description:
                "Total liabilities currently equal or exceed total assets, leaving zero or negative equity buffer. Focus on debt restructuring and profitable operations to rebuild net worth.",
            linkedIndicator: "debtToEquityRatio",
            indicatorValue: "Negative / Zero Equity",
            targetBenchmark: "Positive Equity"
        });
    }

    // 3. Profitability
    if (ind.netProfitMargin !== null && ind.netProfitMargin < 0.08) {
        const pct = (ind.netProfitMargin * 100).toFixed(1);
        recommendations.push({
            category: "Profitability",
            priority: ind.netProfitMargin < 0 ? "High" : "Medium",
            title:
                ind.netProfitMargin < 0
                    ? "Return business operations to net profitability"
                    : "Improve operating and net profit margins",
            description: `Your Net Profit Margin is ${pct}%. Review direct material costs, supplier pricing, and fixed overhead efficiency to expand margin above 8–10%.`,
            linkedIndicator: "netProfitMargin",
            indicatorValue: `${pct}%`,
            targetBenchmark: ">= 10.0%"
        });
    }

    // 4. Cash Flow & Debt Service Coverage
    if (
        (ind.cashFlowMargin !== null && ind.cashFlowMargin < 0.05) ||
        (ind.debtServiceCoverage !== null && ind.debtServiceCoverage < 1.25)
    ) {
        const dscrText =
            ind.debtServiceCoverage !== null
                ? ` and Debt Service Coverage Ratio is ${ind.debtServiceCoverage}x`
                : "";
        recommendations.push({
            category: "Cash Flow",
            priority:
                (ind.cashFlowMargin !== null && ind.cashFlowMargin < 0) ||
                (ind.debtServiceCoverage !== null && ind.debtServiceCoverage < 1.0)
                    ? "High"
                    : "Medium",
            title: "Improve operating cash flow generation",
            description: `Operating Cash Flow margin is ${
                ind.cashFlowMargin !== null ? (ind.cashFlowMargin * 100).toFixed(1) + "%" : "low"
            }${dscrText}. Align customer invoice terms with supplier credit cycles and maintain a dedicated debt-service reserve.`,
            linkedIndicator: "debtServiceCoverage",
            indicatorValue:
                ind.debtServiceCoverage !== null ? `${ind.debtServiceCoverage}x DSCR` : "Weak OCF",
            targetBenchmark: ">= 1.35x DSCR"
        });
    }

    // 5. Repayment Behaviour
    const delayed = Number(financialData.delayedPaymentsCount || 0);
    if (
        financialData.repaymentHistory === "delayed" ||
        financialData.repaymentHistory === "default" ||
        delayed > 0
    ) {
        recommendations.push({
            category: "Repayment History",
            priority: "High",
            title: "Eliminate delayed loan and credit repayments",
            description: `Recorded repayment status is '${financialData.repaymentHistory}' with ${delayed} delayed payment(s). Set up automated EMI/invoice reminders and clear overdue dues to rebuild payment credibility.`,
            linkedIndicator: "repaymentHistory",
            indicatorValue: `${financialData.repaymentHistory} (${delayed} delays)`,
            targetBenchmark: "On-time (0 delays)"
        });
    } else if (financialData.repaymentHistory === "on-time") {
        recommendations.push({
            category: "Repayment History",
            priority: "Low",
            title: "Sustain spotless repayment track record",
            description:
                "Your on-time repayment history is a major positive driver of your credit profile. Continue automated scheduling for all EMIs and trade credit obligations.",
            linkedIndicator: "repaymentHistory",
            indicatorValue: "Always On Time",
            targetBenchmark: "On-time"
        });
    }

    // 6. Revenue Growth
    if (ind.revenueGrowth !== null && ind.revenueGrowth < 0) {
        recommendations.push({
            category: "Revenue Growth",
            priority: "Medium",
            title: "Stabilize revenue contraction",
            description: `Year-over-year revenue changed by ${(ind.revenueGrowth * 100).toFixed(
                1
            )}%. Diversify customer concentration and evaluate higher-margin recurring contracts.`,
            linkedIndicator: "revenueGrowth",
            indicatorValue: `${(ind.revenueGrowth * 100).toFixed(1)}%`,
            targetBenchmark: "> 0% YoY"
        });
    }

    // 7. Documentation Completeness
    if (missing.length > 0) {
        recommendations.push({
            category: "Documentation",
            priority: "Medium",
            title: "Complete missing financial disclosures",
            description: `Missing fields (${missing.join(
                ", "
            )}) triggered conservative baseline scoring. Maintain audited financial statements and submit complete figures in your next assessment.`,
            linkedIndicator: "dataCompleteness",
            indicatorValue: `${scoringResult.dataCompleteness}% complete`,
            targetBenchmark: "100% complete"
        });
    }

    return recommendations;
}

module.exports = {
    generateRecommendations
};
