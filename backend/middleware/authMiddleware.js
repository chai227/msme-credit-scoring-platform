const { initFirebase } = require("../config/firebase");

function createAuthMiddleware({ repo, verifyTokenFn = null }) {
    async function verifyToken(req, res, next) {
        const authHeader = req.headers.authorization || "";
        if (!authHeader.startsWith("Bearer ")) {
            return res.status(401).json({
                error: "Unauthorized: Missing or malformed Authorization Bearer token."
            });
        }

        const idToken = authHeader.slice(7).trim();
        if (!idToken) {
            return res.status(401).json({
                error: "Unauthorized: Empty Firebase ID token."
            });
        }

        try {
            let decoded;
            if (verifyTokenFn) {
                decoded = await verifyTokenFn(idToken);
            } else {
                const { auth } = initFirebase();
                decoded = await auth.verifyIdToken(idToken);
            }

            // Server-controlled role resolution:
            // Custom claims take highest precedence; fallback to Firestore user doc (never client payload)
            let role = "msme";
            let userProfile = null;
            try {
                userProfile = await repo.getUserById(decoded.uid);
            } catch (repoErr) {
                // If store is unconfigured, still surface 503 cleanly on protected data endpoints
                if (repoErr.code === "FIRESTORE_NOT_CONFIGURED") {
                    return res.status(503).json({
                        error: repoErr.message,
                        code: repoErr.code
                    });
                }
            }

            if (decoded.admin === true || decoded.role === "admin") {
                role = "admin";
            } else if (userProfile && userProfile.role) {
                role = userProfile.role;
            } else if (decoded.role) {
                role = decoded.role;
            }

            req.user = {
                uid: decoded.uid,
                email: decoded.email || userProfile?.email || "",
                name: decoded.name || userProfile?.fullName || "",
                role,
                claims: decoded
            };
            req.userProfile = userProfile;
            return next();
        } catch (err) {
            return res.status(401).json({
                error: "Unauthorized: Invalid or expired Firebase ID token.",
                details: err.message
            });
        }
    }

    function requireRole(...allowedRoles) {
        return (req, res, next) => {
            if (!req.user) {
                return res.status(401).json({ error: "Unauthorized." });
            }
            if (!allowedRoles.includes(req.user.role)) {
                return res.status(403).json({
                    error: `Forbidden: Requires role ${allowedRoles.join(" or ")}.`
                });
            }
            return next();
        };
    }

    return {
        verifyToken,
        requireRole
    };
}

module.exports = {
    createAuthMiddleware
};
