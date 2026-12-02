const test = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

const { createApp } = require("../app");
const { createRepository, createMemoryStore } = require("../models/repository");

function buildTestHarness() {
    const store = createMemoryStore();
    const repo = createRepository(store);

    const tokenUsers = {
        "token-msme-1": { uid: "user_msme_1", email: "owner1@msme.test", name: "Owner One" },
        "token-msme-2": { uid: "user_msme_2", email: "owner2@msme.test", name: "Owner Two" },
        "token-admin": {
            uid: "user_admin_1",
            email: "admin@msme.test",
            name: "Platform Admin",
            admin: true,
            role: "admin"
        }
    };

    const verifyTokenFn = async (token) => {
        if (!tokenUsers[token]) {
            throw new Error("Invalid test token");
        }
        return tokenUsers[token];
    };

    const mlPredictor = async () => ({
        available: true,
        defaultProbability: 0.142,
        defaultProbabilityPercent: 14.2,
        riskPrediction: "Low Default Risk",
        predictedClass: 0,
        modelName: "LogisticRegression",
        modelVersion: "ml-demo-v1.0",
        calibrationNote: "Test stub response",
        topRiskDrivers: []
    });

    const app = createApp({ repo, verifyTokenFn, mlPredictor });
    return { app, repo };
}

test("Protected routes reject missing or invalid tokens with 401", async () => {
    const { app } = buildTestHarness();

    const noAuth = await request(app).get("/api/dashboard");
    assert.equal(noAuth.status, 401);

    const badAuth = await request(app)
        .get("/api/dashboard")
        .set("Authorization", "Bearer invalid-token");
    assert.equal(badAuth.status, 401);
});

test("End-to-end authenticated MSME workflow and strict user isolation", async () => {
    const { app } = buildTestHarness();

    // 1. Register user 1 profile (attempting role: "admin" must be ignored)
    const regRes = await request(app)
        .post("/api/auth/register-profile")
        .set("Authorization", "Bearer token-msme-1")
        .send({ fullName: "Asha Rao", phone: "+91 9876543210", role: "admin" });
    assert.equal(regRes.status, 201);
    assert.equal(regRes.body.user.role, "msme");

    // 2. Dashboard empty state before assessment
    const emptyDash = await request(app)
        .get("/api/dashboard")
        .set("Authorization", "Bearer token-msme-1");
    assert.equal(emptyDash.status, 200);
    assert.equal(emptyDash.body.hasAssessment, false);
    assert.equal(emptyDash.body.completedAssessmentsCount, 0);

    // 3. Upsert Business Profile
    const bizRes = await request(app)
        .put("/api/business")
        .set("Authorization", "Bearer token-msme-1")
        .send({
            businessName: "Asha Precision Works",
            ownerName: "Asha Rao",
            registrationNumber: "UDYAM-KA-09-001122",
            businessType: "manufacturing",
            industry: "Engineering",
            address: "Plot 44 Peenya",
            state: "Karnataka",
            city: "Bengaluru",
            establishmentYear: 2019,
            employeeCount: 18,
            phone: "+91 9876543210",
            businessEmail: "asha@precision.in"
        });
    assert.equal(bizRes.status, 201);
    assert.equal(bizRes.body.business.profileCompletion, 100);

    // 4. Submit Financial Credit Assessment
    const asmRes = await request(app)
        .post("/api/assessments")
        .set("Authorization", "Bearer token-msme-1")
        .send({
            annualRevenue: 4200000,
            previousYearRevenue: 3500000,
            netProfit: 520000,
            operatingProfit: 680000,
            currentAssets: 1800000,
            totalAssets: 4500000,
            currentLiabilities: 900000,
            totalLiabilities: 1600000,
            outstandingDebt: 1100000,
            annualDebtRepayment: 320000,
            operatingCashFlow: 600000,
            businessAgeYears: 7,
            employeeCount: 18,
            delayedPaymentsCount: 0,
            repaymentHistory: "on-time",
            creditHistoryStatus: "good",
            industry: "Engineering"
        });
    assert.equal(asmRes.status, 201);
    assert.ok(asmRes.body.scoring.creditScore >= 700);
    assert.equal(asmRes.body.mlPrediction.available, true);
    const assessmentId = asmRes.body.assessment.id;

    // 5. Dashboard now reflects real assessment
    const dashRes = await request(app)
        .get("/api/dashboard")
        .set("Authorization", "Bearer token-msme-1");
    assert.equal(dashRes.status, 200);
    assert.equal(dashRes.body.hasAssessment, true);
    assert.equal(dashRes.body.business.businessName, "Asha Precision Works");
    assert.equal(dashRes.body.latestAssessment.id, assessmentId);

    // 6. User 2 CANNOT read User 1's assessment detail
    const forbiddenDetail = await request(app)
        .get(`/api/history/${assessmentId}`)
        .set("Authorization", "Bearer token-msme-2");
    assert.equal(forbiddenDetail.status, 403);

    // 7. MSME user CANNOT access Admin stats
    const forbiddenAdmin = await request(app)
        .get("/api/admin/stats")
        .set("Authorization", "Bearer token-msme-1");
    assert.equal(forbiddenAdmin.status, 403);

    // 8. Admin CAN access Admin stats & assessments
    const adminStats = await request(app)
        .get("/api/admin/stats")
        .set("Authorization", "Bearer token-admin");
    assert.equal(adminStats.status, 200);
    assert.equal(adminStats.body.totals.assessments, 1);

    // 9. Notifications retrieval & mark all read
    const notifRes = await request(app)
        .get("/api/notifications")
        .set("Authorization", "Bearer token-msme-1");
    assert.equal(notifRes.status, 200);
    assert.ok(notifRes.body.unreadCount >= 2);

    const markAll = await request(app)
        .patch("/api/notifications/read-all")
        .set("Authorization", "Bearer token-msme-1");
    assert.equal(markAll.status, 200);

    const notifAfter = await request(app)
        .get("/api/notifications")
        .set("Authorization", "Bearer token-msme-1");
    assert.equal(notifAfter.body.unreadCount, 0);
});
