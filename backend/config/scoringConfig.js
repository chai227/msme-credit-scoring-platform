/**
 * Configurable weighted credit scoring configuration.
 *
 * METHODOLOGY NOTICE:
 * This is a project-specific demonstration scoring engine (range 300-900).
 * It is NOT an officially validated credit bureau or regulatory credit score.
 */

const SCORING_CONFIG = {
    modelVersion: "rule-engine-v1.0.0",
    scoreMin: 300,
    scoreMax: 900,
    methodologyNotice:
        "Project-specific weighted demonstration scoring methodology (300-900), not an officially validated credit bureau score.",

    // Weights must sum to 1.00 (100%)
    weights: {
        paymentHistory: 0.22,
        liquidity: 0.16,
        leverage: 0.18,
        profitability: 0.16,
        cashFlow: 0.14,
        growthAndStability: 0.14
    },

    // Conservative neutral score assigned when optional financial data is missing.
    // Prevents inflating scores due to omitted negative information.
    missingSubScore: 0.35,

    riskThresholds: {
        lowRiskMin: 750,
        moderateRiskMin: 600
    },

    repaymentScores: {
        "on-time": 1.0,
        "mostly-on-time": 0.78,
        delayed: 0.4,
        default: 0.08
    },

    creditHistoryScores: {
        excellent: 1.0,
        good: 0.82,
        average: 0.58,
        poor: 0.22,
        none: 0.42
    }
};

module.exports = SCORING_CONFIG;
