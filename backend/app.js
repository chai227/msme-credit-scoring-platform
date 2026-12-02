const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");

const { createRepository } = require("./models/repository");
const { createAuthMiddleware } = require("./middleware/authMiddleware");
const { createApiRouter } = require("./routes");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");

function createApp(options = {}) {
    const app = express();

    const allowedOrigins = (
        process.env.CORS_ORIGINS ||
        "http://localhost:3000,http://localhost:5500,http://127.0.0.1:5500,http://localhost:5000,https://msme-credit-platform.web.app,https://msme-credit-platform.firebaseapp.com"
    )
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

    app.use(helmet());
    app.use(
        cors({
            origin(origin, callback) {
                if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes("*")) {
                    return callback(null, true);
                }
                return callback(new Error(`CORS origin denied: ${origin}`));
            },
            credentials: true
        })
    );

    app.use(express.json({ limit: "1mb" }));

    if (process.env.NODE_ENV !== "test") {
        app.use(morgan("combined"));
    }

    const repo = options.repo || createRepository(options.store || null);
    const authMiddleware = createAuthMiddleware({
        repo,
        verifyTokenFn: options.verifyTokenFn || null
    });

    app.get("/", (_req, res) => {
        res.json({
            name: "MSME Credit Scoring Platform API",
            version: "1.0.0",
            health: "/api/health"
        });
    });

    app.use(
        "/api",
        createApiRouter({
            repo,
            authMiddleware,
            mlPredictor: options.mlPredictor
        })
    );

    app.use(notFoundHandler);
    app.use(errorHandler);

    return app;
}

module.exports = {
    createApp
};
