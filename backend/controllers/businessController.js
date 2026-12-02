const crypto = require("crypto");
const { validateBusinessProfile } = require("../models/schemas");
const { createNotification } = require("../services/notificationService");

function createBusinessController({ repo }) {
    return {
        async getMyBusiness(req, res) {
            const business = await repo.getBusinessByOwner(req.user.uid);
            if (!business) {
                return res.json({ exists: false, business: null });
            }
            return res.json({ exists: true, business });
        },

        async upsertMyBusiness(req, res) {
            const validation = validateBusinessProfile(req.body);
            if (!validation.valid) {
                return res.status(400).json({
                    error: "Business profile validation failed.",
                    details: validation.errors
                });
            }

            const uid = req.user.uid;
            const existing = await repo.getBusinessByOwner(uid);
            const businessId = existing ? existing.id : `biz_${crypto.randomUUID().slice(0, 12)}`;
            const now = new Date().toISOString();

            const saved = await repo.saveBusiness(businessId, {
                id: businessId,
                ownerId: uid,
                ownerEmail: req.user.email,
                ...validation.data,
                createdAt: existing?.createdAt || now,
                updatedAt: now
            });

            await createNotification(repo, {
                userId: uid,
                type: "profile_update",
                title: existing ? "Business profile updated" : "Business profile created",
                message: `${saved.businessName} (${saved.profileCompletion}% complete) has been saved to Firestore.`
            });

            return res.status(existing ? 200 : 201).json({
                exists: true,
                business: saved
            });
        }
    };
}

module.exports = {
    createBusinessController
};
