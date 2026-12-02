const { computeRiskDistribution, filterByDateRange } = require("../utils/stats");

function createAnalyticsController({ repo }) {
    return {
        async getAnalytics(req, res) {
            const range = req.query.range || "all";
            const allAssessments = await repo.getAssessmentsByUser(req.user.uid);
            const filtered = filterByDateRange(allAssessments, range, "createdAt");

            // Chronological order for trend charts
            const chronological = [...filtered].reverse();

            if (chronological.length === 0) {
                return res.json({
                    hasData: false,
                    range,
                    totalAssessments: allAssessments.length,
                    trends: [],
                    latestIndicators: null,
                    riskDistribution: computeRiskDistribution([])
                });
            }

            const trends = chronological.map((a) => ({
                assessmentId: a.id,
                date: a.createdAt,
                creditScore: a.creditScore,
                riskCategory: a.riskCategory,
                annualRevenue: a.financialSnapshot?.annualRevenue ?? null,
                netProfit: a.financialSnapshot?.netProfit ?? null,
                outstandingDebt: a.financialSnapshot?.outstandingDebt ?? null,
                totalLiabilities: a.financialSnapshot?.totalLiabilities ?? null,
                operatingCashFlow: a.financialSnapshot?.operatingCashFlow ?? null
            }));

            const latest = chronological[chronological.length - 1];

            return res.json({
                hasData: true,
                range,
                totalAssessments: filtered.length,
                trends,
                latestIndicators: latest.indicators || null,
                factorContributions: latest.factorContributions || [],
                riskDistribution: computeRiskDistribution(filtered)
            });
        }
    };
}

module.exports = {
    createAnalyticsController
};
