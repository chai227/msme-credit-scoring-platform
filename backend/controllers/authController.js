const { createNotification } = require("../services/notificationService");

function createAuthController({ repo }) {
    return {
        async me(req, res) {
            const uid = req.user.uid;
            let userDoc = await repo.getUserById(uid);

            if (!userDoc) {
                userDoc = await repo.saveUser(uid, {
                    uid,
                    email: req.user.email,
                    fullName: req.user.name || req.user.email || "User",
                    phone: "",
                    role: req.user.role || "msme",
                    preferences: {
                        emailAlerts: true,
                        scoreChangeAlerts: true
                    },
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString()
                });
            }

            const business = await repo.getBusinessByOwner(uid);
            const notifications = await repo.getNotificationsByUser(uid);
            const unreadNotifications = notifications.filter((n) => !n.read).length;

            res.json({
                user: {
                    uid,
                    email: userDoc.email || req.user.email,
                    fullName: userDoc.fullName || req.user.name,
                    phone: userDoc.phone || "",
                    role: req.user.role,
                    preferences: userDoc.preferences || {
                        emailAlerts: true,
                        scoreChangeAlerts: true
                    },
                    createdAt: userDoc.createdAt
                },
                businessName: business ? business.businessName : null,
                businessId: business ? business.id : null,
                unreadNotifications
            });
        },

        async registerProfile(req, res) {
            const uid = req.user.uid;
            const { fullName, phone, role } = req.body || {};

            if (typeof fullName !== "string" || fullName.trim().length < 2) {
                return res.status(400).json({ error: "Full name (at least 2 characters) is required." });
            }

            // Never allow self-assignment of admin role from frontend
            const allowedSelfRoles = ["msme", "lender"];
            const safeRole = allowedSelfRoles.includes(role) ? role : "msme";

            const existing = await repo.getUserById(uid);
            const now = new Date().toISOString();

            const saved = await repo.saveUser(uid, {
                uid,
                email: req.user.email,
                fullName: fullName.trim(),
                phone: typeof phone === "string" ? phone.trim() : "",
                role: existing?.role === "admin" ? "admin" : safeRole,
                preferences: existing?.preferences || {
                    emailAlerts: true,
                    scoreChangeAlerts: true
                },
                createdAt: existing?.createdAt || now,
                updatedAt: now
            });

            if (!existing) {
                await createNotification(repo, {
                    userId: uid,
                    type: "registration",
                    title: "Welcome to MSME Credit Scoring Platform",
                    message:
                        "Your account is active. Complete your business profile and submit your first financial assessment."
                });
            }

            res.status(existing ? 200 : 201).json({ user: saved });
        },

        async updateSettings(req, res) {
            const uid = req.user.uid;
            const { fullName, phone, preferences } = req.body || {};
            const existing = await repo.getUserById(uid);

            const updates = {
                updatedAt: new Date().toISOString()
            };

            if (typeof fullName === "string" && fullName.trim().length >= 2) {
                updates.fullName = fullName.trim();
            }
            if (typeof phone === "string") {
                updates.phone = phone.trim();
            }
            if (preferences && typeof preferences === "object") {
                updates.preferences = {
                    emailAlerts: Boolean(preferences.emailAlerts),
                    scoreChangeAlerts: Boolean(preferences.scoreChangeAlerts)
                };
            }

            const saved = await repo.saveUser(uid, {
                ...(existing || { uid, email: req.user.email, role: req.user.role }),
                ...updates
            });

            await createNotification(repo, {
                userId: uid,
                type: "account",
                title: "Account settings updated",
                message: "Your profile and notification preferences have been saved."
            });

            res.json({ user: saved });
        }
    };
}

module.exports = {
    createAuthController
};
