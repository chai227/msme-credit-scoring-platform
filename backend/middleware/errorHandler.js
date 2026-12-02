function notFoundHandler(req, res) {
    res.status(404).json({
        error: `Route not found: ${req.method} ${req.originalUrl}`
    });
}

function errorHandler(err, req, res, _next) {
    const status = err.status || 500;
    const response = {
        error: err.message || "Internal server error"
    };
    if (err.code) {
        response.code = err.code;
    }
    if (err.details) {
        response.details = err.details;
    }
    if (process.env.NODE_ENV !== "production" && status >= 500) {
        console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err);
    }
    res.status(status).json(response);
}

function asyncHandler(fn) {
    return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

module.exports = {
    notFoundHandler,
    errorHandler,
    asyncHandler
};
