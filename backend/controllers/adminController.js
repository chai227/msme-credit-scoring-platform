const { initFirebase } = require("../config/firebase");
const { computeRiskDistribution } = require("../utils/stats");

function createAdminController({ repo }) {
    return {
        async getStats(_req, res) {
            const [users, businesses, assessments] = await Promise.all([
                repo.getAllUsers(),
                repo.getAllBusinesses(),
                repo.getAllAssessments()
            ]);

            const riskDistribution = computeRiskDistribution(assessments);
            const avgScore =
                assessments.length > 0
                    ? Math.round(
                          assessments.reduce((acc, a) => acc + (a.creditScore || 0), 0) /
                              assessments.length
                      )
                    : null;

            return res.json({
                totals: {
                    users: users.length,
                    businesses: businesses.length,
                    assessments: assessments.length,
                    averageScore: avgScore
                },
                riskDistribution,
                recentAssessments: assessments.slice(0, 10).map((a) => ({
                    id: a.id,
                    userId: a.userId,
                    businessName: a.businessName,
                    creditScore: a.creditScore,
                    riskCategory: a.riskCategory,
                    mlRiskPrediction: a.mlPrediction?.riskPrediction || null,
                    status: a.status,
                    createdAt: a.createdAt
                })),
                recentActivity: [
                    ...assessments.slice(0, 5).map((a) => ({
                        type: "assessment",
                        summary: `${a.businessName} scored ${a.creditScore} (${a.riskCategory})`,
                        timestamp: a.createdAt
                    })),
                    ...businesses.slice(0, 5).map((b) => ({
                        type: "business",
                        summary: `${b.businessName} profile updated (${b.profileCompletion}%)`,
                        timestamp: b.updatedAt || b.createdAt
                    }))
                ]
                    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
                    .slice(0, 10)
            });
        },

        async listUsers(_req, res) {
            const [users, businesses, assessments] = await Promise.all([
                repo.getAllUsers(),
                repo.getAllBusinesses(),
                repo.getAllAssessments()
            ]);

            const bizByOwner = new Map(businesses.map((b) => [b.ownerId, b.businessName]));
            const countByUser = new Map();
            for (const a of assessments) {
                countByUser.set(a.userId, (countByUser.get(a.userId) || 0) + 1);
            }

            return res.json({
                users: users.map((u) => ({
                    uid: u.uid || u.id,
                    fullName: u.fullName,
                    email: u.email,
                    phone: u.phone || "",
                    role: u.role || "msme",
                    businessName: bizByOwner.get(u.uid || u.id) || null,
                    assessmentsCount: countByUser.get(u.uid || u.id) || 0,
                    createdAt: u.createdAt
                }))
            });
        },

        async updateUserRole(req, res) {
            const targetUid = req.params.uid;
            const { role } = req.body || {};
            const allowedRoles = ["msme", "lender", "admin"];

            if (!allowedRoles.includes(role)) {
                return res.status(400).json({
                    error: `Invalid role. Must be one of: ${allowedRoles.join(", ")}.`
                });
            }

            const existing = await repo.getUserById(targetUid);
            if (!existing) {
                return res.status(404).json({ error: "User not found." });
            }

            // Update Firebase Auth custom claims when Admin Auth SDK has credentials
            let customClaimsUpdated = false;
            try {
                const { auth, mode } = initFirebase();
                if (mode === "service-account" || mode === "application-default") {
                    await auth.setCustomUserClaims(targetUid, {
                        role,
                        admin: role === "admin"
                    });
                    customClaimsUpdated = true;
                }
            } catch (err) {
                console.warn("Could not update Firebase custom claims:", err.message);
            }

            const updated = await repo.saveUser(targetUid, {
                ...existing,
                role,
                updatedAt: new Date().toISOString()
            });

            return res.json({
                user: updated,
                customClaimsUpdated
            });
        },

        async listAssessments(_req, res) {
            const assessments = await repo.getAllAssessments();
            return res.json({
                assessments: assessments.map((a) => ({
                    id: a.id,
                    userId: a.userId,
                    businessName: a.businessName,
                    creditScore: a.creditScore,
                    riskCategory: a.riskCategory,
                    mlRiskPrediction: a.mlPrediction?.riskPrediction || null,
                    mlDefaultProbabilityPercent: a.mlPrediction?.defaultProbabilityPercent ?? null,
                    status: a.status,
                    createdAt: a.createdAt
                }))
            });
        }
    };
}

module.exports = {
    createAdminController
};
