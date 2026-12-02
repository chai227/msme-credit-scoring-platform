function computeRiskDistribution(assessments) {
    const counts = {
        "Low Risk": 0,
        "Moderate Risk": 0,
        "High Risk": 0
    };
    for (const a of assessments) {
        const cat = a.riskCategory;
        if (Object.prototype.hasOwnProperty.call(counts, cat)) {
            counts[cat] += 1;
        }
    }
    return counts;
}

function filterByDateRange(items, range = "all", dateField = "createdAt") {
    if (!range || range === "all") return items;
    const now = Date.now();
    let days = null;
    if (range === "30d") days = 30;
    else if (range === "6m") days = 183;
    else if (range === "1y") days = 365;
    if (!days) return items;

    const cutoff = now - days * 24 * 60 * 60 * 1000;
    return items.filter((item) => {
        const ts = new Date(item[dateField] || 0).getTime();
        return ts >= cutoff;
    });
}

module.exports = {
    computeRiskDistribution,
    filterByDateRange
};
