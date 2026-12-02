const crypto = require("crypto");
const { validateFinancialSubmission } = require("../models/schemas");
const { calculateCreditScore } = require("../services/scoringEngine");
const { generateRecommendations } = require("../services/recommendationEngine");
const { predictDefaultRisk } = require("../services/mlClient");
const { createNotification } = require("../services/notificationService");

function newId(prefix) {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
}

function createCreditController({ repo, mlPredictor = predictDefaultRisk }) {
    return {
        async previewCalculate(req, res) {
            const validation = validateFinancialSubmission(req.body);
            if (!validation.valid) {
                return res.status(400).json({
                    error: "Financial validation failed.",
                    details: validation.errors
                });
            }
            const scoring = calculateCreditScore(validation.data);
            const recommendations = generateRecommendations(scoring, validation.data);
            const mlPrediction = await mlPredictor(validation.data, scoring.indicators);

            return res.json({
                scoring,
                mlPrediction,
                recommendations
            });
        },

        async listFinancialRecords(req, res) {
            const records = await repo.getFinancialRecordsByUser(req.user.uid);
            return res.json({ records });
        },

        async createFinancialRecord(req, res) {
            const validation = validateFinancialSubmission(req.body);
            if (!validation.valid) {
                return res.status(400).json({
                    error: "Financial record validation failed.",
                    details: validation.errors
                });
            }

            const uid = req.user.uid;
            const business = await repo.getBusinessByOwner(uid);
            const recordId = newId("fin");
            const now = new Date().toISOString();

            const saved = await repo.saveFinancialRecord(recordId, {
                id: recordId,
                userId: uid,
                businessId: business?.id || null,
                businessName: business?.businessName || null,
                ...validation.data,
                createdAt: now,
                updatedAt: now
            });

            return res.status(201).json({ record: saved });
        },

        async updateFinancialRecord(req, res) {
            const existing = await repo.getFinancialRecordById(req.params.recordId);
            if (!existing) {
                return res.status(404).json({ error: "Financial record not found." });
            }
            if (existing.userId !== req.user.uid && req.user.role !== "admin") {
                return res.status(403).json({ error: "Forbidden: You cannot modify another user's record." });
            }

            const validation = validateFinancialSubmission(req.body);
            if (!validation.valid) {
                return res.status(400).json({
                    error: "Financial record validation failed.",
                    details: validation.errors
                });
            }

            const updated = await repo.saveFinancialRecord(existing.id, {
                ...existing,
                ...validation.data,
                updatedAt: new Date().toISOString()
            });

            return res.json({ record: updated });
        },

        async submitAssessment(req, res) {
            const validation = validateFinancialSubmission(req.body);
            if (!validation.valid) {
                return res.status(400).json({
                    error: "Financial assessment validation failed.",
                    details: validation.errors
                });
            }

            const uid = req.user.uid;
            const business = await repo.getBusinessByOwner(uid);
            const previousAssessments = await repo.getAssessmentsByUser(uid);
            const previousLatest = previousAssessments[0] || null;

            const now = new Date().toISOString();
            const recordId = newId("fin");
            const assessmentId = newId("asm");
            const scoreId = newId("scr");
            const recBatchId = newId("rec");

            // 1. Save financial record
            const financialRecord = await repo.saveFinancialRecord(recordId, {
                id: recordId,
                userId: uid,
                businessId: business?.id || null,
                businessName: business?.businessName || req.body.businessName || "Registered MSME",
                ...validation.data,
                createdAt: now,
                updatedAt: now
            });

            // 2. Run explainable scoring engine
            const scoring = calculateCreditScore(validation.data);

            // 3. Call Python ML default-risk prediction service (kept distinct from 300-900 score)
            const mlPrediction = await mlPredictor(validation.data, scoring.indicators);

            // 4. Generate personalized recommendations
            const recItems = generateRecommendations(scoring, validation.data);

            // 5. Persist assessment, credit score, and recommendations
            const businessName =
                business?.businessName || req.userProfile?.fullName || req.user.email || "MSME Account";

            const assessmentDoc = await repo.saveAssessment(assessmentId, {
                id: assessmentId,
                userId: uid,
                businessId: business?.id || null,
                businessName,
                financialRecordId: recordId,
                creditScoreId: scoreId,
                recommendationBatchId: recBatchId,
                status: "Completed",
                creditScore: scoring.creditScore,
                riskCategory: scoring.riskCategory,
                scoreBandLabel: scoring.scoreBandLabel,
                modelVersion: scoring.modelVersion,
                dataCompleteness: scoring.dataCompleteness,
                indicators: scoring.indicators,
                factorContributions: scoring.factorContributions,
                positiveIndicators: scoring.positiveIndicators,
                negativeIndicators: scoring.negativeIndicators,
                financialSnapshot: {
                    annualRevenue: validation.data.annualRevenue,
                    previousYearRevenue: validation.data.previousYearRevenue,
                    netProfit: validation.data.netProfit,
                    operatingProfit: validation.data.operatingProfit,
                    currentAssets: validation.data.currentAssets,
                    totalAssets: validation.data.totalAssets,
                    currentLiabilities: validation.data.currentLiabilities,
                    totalLiabilities: validation.data.totalLiabilities,
                    outstandingDebt: validation.data.outstandingDebt,
                    annualDebtRepayment: validation.data.annualDebtRepayment,
                    operatingCashFlow: validation.data.operatingCashFlow,
                    businessAgeYears: validation.data.businessAgeYears,
                    employeeCount: validation.data.employeeCount,
                    repaymentHistory: validation.data.repaymentHistory,
                    creditHistoryStatus: validation.data.creditHistoryStatus,
                    industry: validation.data.industry
                },
                mlPrediction,
                createdAt: now
            });

            await repo.saveCreditScore(scoreId, {
                id: scoreId,
                userId: uid,
                businessId: business?.id || null,
                assessmentId,
                creditScore: scoring.creditScore,
                riskCategory: scoring.riskCategory,
                modelVersion: scoring.modelVersion,
                methodologyNotice: scoring.methodologyNotice,
                indicators: scoring.indicators,
                factorContributions: scoring.factorContributions,
                mlDefaultProbability: mlPrediction.defaultProbability,
                mlRiskPrediction: mlPrediction.riskPrediction,
                createdAt: now
            });

            await repo.saveRecommendationBatch(recBatchId, {
                id: recBatchId,
                userId: uid,
                businessId: business?.id || null,
                assessmentId,
                items: recItems,
                createdAt: now
            });

            // 6. Create notifications
            await createNotification(repo, {
                userId: uid,
                type: "assessment_completed",
                title: `Credit assessment completed (${scoring.creditScore} / 900)`,
                message: `Your latest assessment is classified as ${scoring.riskCategory}.`,
                metadata: { assessmentId, creditScore: scoring.creditScore }
            });

            if (previousLatest && previousLatest.creditScore !== scoring.creditScore) {
                const delta = scoring.creditScore - previousLatest.creditScore;
                const direction = delta > 0 ? "increased" : "decreased";
                await createNotification(repo, {
                    userId: uid,
                    type: "score_change",
                    title: `Credit score ${direction} by ${Math.abs(delta)} points`,
                    message: `Score moved from ${previousLatest.creditScore} to ${scoring.creditScore}.`,
                    metadata: { assessmentId, delta }
                });
            }

            if (recItems.length > 0) {
                await createNotification(repo, {
                    userId: uid,
                    type: "recommendations",
                    title: `${recItems.length} personalized financial recommendations generated`,
                    message: `Top focus area: ${recItems[0].title}`,
                    metadata: { assessmentId }
                });
            }

            return res.status(201).json({
                assessment: assessmentDoc,
                financialRecord,
                scoring,
                mlPrediction,
                recommendations: recItems
            });
        },

        async getLatestScore(req, res) {
            const uid = req.user.uid;
            const requestedId = req.query.assessmentId;

            const assessments = await repo.getAssessmentsByUser(uid);
            if (assessments.length === 0) {
                return res.json({
                    hasAssessment: false,
                    assessment: null,
                    recommendations: []
                });
            }

            let target = assessments[0];
            if (requestedId) {
                const found = assessments.find((a) => a.id === requestedId);
                if (!found) {
                    return res.status(404).json({ error: "Requested assessment not found." });
                }
                target = found;
            }

            const recBatches = await repo.getRecommendationsByUser(uid);
            const matchingRec =
                recBatches.find((r) => r.assessmentId === target.id) || recBatches[0] || null;

            return res.json({
                hasAssessment: true,
                assessment: target,
                previousScore: assessments[1]?.creditScore ?? null,
                recommendations: matchingRec ? matchingRec.items : []
            });
        },

        async getDashboard(req, res) {
            const uid = req.user.uid;
            const [userDoc, business, assessments, recBatches, notifications] = await Promise.all([
                repo.getUserById(uid),
                repo.getBusinessByOwner(uid),
                repo.getAssessmentsByUser(uid),
                repo.getRecommendationsByUser(uid),
                repo.getNotificationsByUser(uid)
            ]);

            const latest = assessments[0] || null;
            const previous = assessments[1] || null;
            const scoreDelta =
                latest && previous ? latest.creditScore - previous.creditScore : null;

            return res.json({
                user: {
                    uid,
                    fullName: userDoc?.fullName || req.user.name || req.user.email,
                    email: userDoc?.email || req.user.email,
                    role: req.user.role
                },
                business: business || null,
                hasAssessment: Boolean(latest),
                completedAssessmentsCount: assessments.length,
                latestAssessment: latest,
                scoreDelta,
                creditScoreHistory: assessments
                    .slice(0, 10)
                    .reverse()
                    .map((a) => ({
                        assessmentId: a.id,
                        date: a.createdAt,
                        creditScore: a.creditScore,
                        riskCategory: a.riskCategory
                    })),
                latestRecommendations: recBatches[0]?.items?.slice(0, 4) || [],
                recentNotifications: notifications.slice(0, 5),
                unreadNotificationsCount: notifications.filter((n) => !n.read).length
            });
        },

        async getRecommendations(req, res) {
            const uid = req.user.uid;
            const [assessments, recBatches] = await Promise.all([
                repo.getAssessmentsByUser(uid),
                repo.getRecommendationsByUser(uid)
            ]);

            if (assessments.length === 0) {
                return res.json({
                    hasAssessment: false,
                    recommendations: []
                });
            }

            const latestAssessment = assessments[0];
            const latestBatch =
                recBatches.find((b) => b.assessmentId === latestAssessment.id) || recBatches[0];

            return res.json({
                hasAssessment: true,
                assessmentId: latestAssessment.id,
                creditScore: latestAssessment.creditScore,
                riskCategory: latestAssessment.riskCategory,
                generatedAt: latestBatch?.createdAt || latestAssessment.createdAt,
                recommendations: latestBatch?.items || []
            });
        },

        async getHistory(req, res) {
            const assessments = await repo.getAssessmentsByUser(req.user.uid);
            return res.json({
                assessments: assessments.map((a) => ({
                    id: a.id,
                    createdAt: a.createdAt,
                    businessName: a.businessName,
                    creditScore: a.creditScore,
                    riskCategory: a.riskCategory,
                    status: a.status || "Completed",
                    mlRiskPrediction: a.mlPrediction?.riskPrediction || null,
                    mlDefaultProbabilityPercent: a.mlPrediction?.defaultProbabilityPercent ?? null,
                    annualRevenue: a.financialSnapshot?.annualRevenue ?? null,
                    netProfit: a.financialSnapshot?.netProfit ?? null
                }))
            });
        },

        async getHistoryDetail(req, res) {
            const assessment = await repo.getAssessmentById(req.params.assessmentId);
            if (!assessment) {
                return res.status(404).json({ error: "Assessment not found." });
            }
            if (assessment.userId !== req.user.uid && req.user.role !== "admin") {
                return res.status(403).json({
                    error: "Forbidden: You cannot access another user's assessment."
                });
            }
            return res.json({ assessment });
        },

        async compareHistory(req, res) {
            const { leftId, rightId } = req.query;
            if (!leftId || !rightId) {
                return res
                    .status(400)
                    .json({ error: "Both leftId and rightId query parameters are required." });
            }

            const [left, right] = await Promise.all([
                repo.getAssessmentById(leftId),
                repo.getAssessmentById(rightId)
            ]);

            if (!left || !right) {
                return res.status(404).json({ error: "One or both assessments were not found." });
            }

            if (
                (left.userId !== req.user.uid || right.userId !== req.user.uid) &&
                req.user.role !== "admin"
            ) {
                return res.status(403).json({
                    error: "Forbidden: Cannot compare assessments belonging to another user."
                });
            }

            return res.json({
                left,
                right,
                comparison: {
                    scoreDelta: right.creditScore - left.creditScore,
                    revenueDelta:
                        (right.financialSnapshot?.annualRevenue ?? 0) -
                        (left.financialSnapshot?.annualRevenue ?? 0),
                    profitDelta:
                        (right.financialSnapshot?.netProfit ?? 0) -
                        (left.financialSnapshot?.netProfit ?? 0),
                    debtDelta:
                        (right.financialSnapshot?.outstandingDebt ?? 0) -
                        (left.financialSnapshot?.outstandingDebt ?? 0)
                }
            });
        }
    };
}

module.exports = {
    createCreditController
};
