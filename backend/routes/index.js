const express = require("express");
const { asyncHandler } = require("../middleware/errorHandler");
const { getFirebaseStatus } = require("../config/firebase");
const { getMlServiceHealth } = require("../services/mlClient");

const { createAuthController } = require("../controllers/authController");
const { createBusinessController } = require("../controllers/businessController");
const { createCreditController } = require("../controllers/creditController");
const { createAnalyticsController } = require("../controllers/analyticsController");
const { createNotificationController } = require("../controllers/notificationController");
const { createAdminController } = require("../controllers/adminController");

function createApiRouter({ repo, authMiddleware, mlPredictor }) {
    const router = express.Router();
    const { verifyToken, requireRole } = authMiddleware;

    const authCtrl = createAuthController({ repo });
    const businessCtrl = createBusinessController({ repo });
    const creditCtrl = createCreditController({ repo, mlPredictor });
    const analyticsCtrl = createAnalyticsController({ repo });
    const notificationCtrl = createNotificationController({ repo });
    const adminCtrl = createAdminController({ repo });

    // Public health endpoint
    router.get(
        "/health",
        asyncHandler(async (_req, res) => {
            const mlHealth = await getMlServiceHealth();
            res.json({
                status: "ok",
                service: "msme-credit-backend",
                timestamp: new Date().toISOString(),
                firebase: getFirebaseStatus(),
                mlService: mlHealth
            });
        })
    );

    // Protected routes below require verified Firebase ID token
    router.use(verifyToken);

    // Auth & Settings
    router.get("/auth/me", asyncHandler(authCtrl.me));
    router.post("/auth/register-profile", asyncHandler(authCtrl.registerProfile));
    router.put("/auth/settings", asyncHandler(authCtrl.updateSettings));

    // Business Profile
    router.get("/business", asyncHandler(businessCtrl.getMyBusiness));
    router.post("/business", asyncHandler(businessCtrl.upsertMyBusiness));
    router.put("/business", asyncHandler(businessCtrl.upsertMyBusiness));

    // Financial Records
    router.get("/financial", asyncHandler(creditCtrl.listFinancialRecords));
    router.post("/financial", asyncHandler(creditCtrl.createFinancialRecord));
    router.put("/financial/:recordId", asyncHandler(creditCtrl.updateFinancialRecord));

    // Credit Scoring & Assessments
    router.post("/credit/calculate", asyncHandler(creditCtrl.previewCalculate));
    router.post("/assessments", asyncHandler(creditCtrl.submitAssessment));
    router.get("/credit/latest", asyncHandler(creditCtrl.getLatestScore));
    router.get("/dashboard", asyncHandler(creditCtrl.getDashboard));

    // Analytics & Recommendations
    router.get("/analytics", asyncHandler(analyticsCtrl.getAnalytics));
    router.get("/recommendations", asyncHandler(creditCtrl.getRecommendations));

    // Assessment History & Comparison
    router.get("/history", asyncHandler(creditCtrl.getHistory));
    router.get("/history/compare", asyncHandler(creditCtrl.compareHistory));
    router.get("/history/:assessmentId", asyncHandler(creditCtrl.getHistoryDetail));

    // Notifications
    router.get("/notifications", asyncHandler(notificationCtrl.list));
    router.post("/notifications", asyncHandler(notificationCtrl.create));
    router.patch("/notifications/read-all", asyncHandler(notificationCtrl.markAllAsRead));
    router.patch("/notifications/:id/read", asyncHandler(notificationCtrl.markAsRead));

    // Admin Console (Strictly server-controlled admin role)
    router.get("/admin/stats", requireRole("admin"), asyncHandler(adminCtrl.getStats));
    router.get("/admin/users", requireRole("admin"), asyncHandler(adminCtrl.listUsers));
    router.patch(
        "/admin/users/:uid/role",
        requireRole("admin"),
        asyncHandler(adminCtrl.updateUserRole)
    );
    router.get(
        "/admin/assessments",
        requireRole("admin"),
        asyncHandler(adminCtrl.listAssessments)
    );

    return router;
}

module.exports = {
    createApiRouter
};
