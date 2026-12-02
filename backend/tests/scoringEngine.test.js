const test = require("node:test");
const assert = require("node:assert/strict");
const { calculateCreditScore } = require("../services/scoringEngine");
const { generateRecommendations } = require("../services/recommendationEngine");
const { validateFinancialSubmission, validateBusinessProfile } = require("../models/schemas");

test("calculateCreditScore computes healthy indicators and Low Risk score for strong MSME financials", () => {
    const result = calculateCreditScore({
        annualRevenue: 5000000,
        previousYearRevenue: 4000000,
        netProfit: 900000,
        operatingProfit: 1100000,
        currentAssets: 2500000,
        totalAssets: 6000000,
        currentLiabilities: 1000000,
        totalLiabilities: 1500000,
        outstandingDebt: 1000000,
        annualDebtRepayment: 300000,
        operatingCashFlow: 950000,
        businessAgeYears: 8,
        employeeCount: 30,
        delayedPaymentsCount: 0,
        repaymentHistory: "on-time",
        creditHistoryStatus: "excellent",
        industry: "Manufacturing"
    });

    assert.ok(result.creditScore >= 750 && result.creditScore <= 900);
    assert.equal(result.riskCategory, "Low Risk");
    assert.equal(result.indicators.currentRatio, 2.5);
    assert.equal(result.indicators.debtToAssetRatio, 0.25);
    assert.equal(result.indicators.debtToEquityMeaningful, true);
    assert.equal(result.indicators.netProfitMargin, 0.18);
    assert.equal(result.indicators.revenueGrowth, 0.25);
    assert.equal(result.dataCompleteness, 100);
});

test("calculateCreditScore assigns High Risk and actionable recommendations for distressed financials", () => {
    const distressed = {
        annualRevenue: 1500000,
        previousYearRevenue: 2000000,
        netProfit: -150000,
        operatingProfit: -80000,
        currentAssets: 300000,
        totalAssets: 1200000,
        currentLiabilities: 600000,
        totalLiabilities: 1050000,
        outstandingDebt: 900000,
        annualDebtRepayment: 450000,
        operatingCashFlow: 100000,
        businessAgeYears: 1,
        employeeCount: 4,
        delayedPaymentsCount: 4,
        repaymentHistory: "delayed",
        creditHistoryStatus: "poor",
        industry: "Retail"
    };

    const result = calculateCreditScore(distressed);
    const recs = generateRecommendations(result, distressed);

    assert.ok(result.creditScore >= 300 && result.creditScore < 600);
    assert.equal(result.riskCategory, "High Risk");
    assert.ok(result.negativeIndicators.length >= 3);
    assert.ok(recs.some((r) => r.linkedIndicator === "currentRatio"));
    assert.ok(recs.some((r) => r.linkedIndicator === "debtToAssetRatio"));
    assert.ok(recs.some((r) => r.linkedIndicator === "netProfitMargin"));
    assert.ok(recs.some((r) => r.linkedIndicator === "repaymentHistory"));
});

test("missing data does not inflate credit score", () => {
    const sparse = calculateCreditScore({
        annualRevenue: 1000000,
        netProfit: 100000
    });
    assert.ok(sparse.missingFields.length >= 3);
    assert.ok(sparse.dataCompleteness < 100);
    assert.ok(sparse.creditScore < 650);
});

test("validateFinancialSubmission rejects impossible asset/liability values and negative revenues", () => {
    const res = validateFinancialSubmission({
        annualRevenue: -100,
        previousYearRevenue: 1000,
        netProfit: 100,
        operatingProfit: 120,
        currentAssets: 5000,
        totalAssets: 3000, // invalid: current > total
        currentLiabilities: 2000,
        totalLiabilities: 1500, // invalid: current > total
        outstandingDebt: 1000,
        annualDebtRepayment: 200,
        operatingCashFlow: 300,
        businessAgeYears: 3,
        employeeCount: 0, // invalid: < 1
        repaymentHistory: "on-time",
        creditHistoryStatus: "good",
        industry: "Services"
    });

    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes("Current assets cannot exceed total assets")));
    assert.ok(res.errors.some((e) => e.includes("Current liabilities cannot exceed total liabilities")));
    assert.ok(res.errors.some((e) => e.includes("Annual revenue must be a non-negative number")));
    assert.ok(res.errors.some((e) => e.includes("Employee count must be at least 1")));
});

test("validateBusinessProfile validates required fields and calculates completion", () => {
    const ok = validateBusinessProfile({
        businessName: "Apex Textiles",
        ownerName: "R. Sharma",
        registrationNumber: "UDYAM-KA-01-0012345",
        businessType: "manufacturing",
        industry: "Textiles",
        address: "12 Industrial Area",
        state: "Karnataka",
        city: "Bengaluru",
        establishmentYear: 2018,
        employeeCount: 25,
        phone: "+91 9876543210",
        businessEmail: "finance@apextextiles.in"
    });

    assert.equal(ok.valid, true);
    assert.equal(ok.data.profileCompletion, 100);
});
