function toOptionalNumber(val) {
    if (val === undefined || val === null || val === "") {
        return null;
    }
    const num = Number(val);
    return Number.isFinite(num) ? num : NaN;
}

function validateNonEmptyString(val, fieldLabel, errors) {
    if (typeof val !== "string" || val.trim().length === 0) {
        errors.push(`${fieldLabel} is required.`);
        return "";
    }
    return val.trim();
}

function validateBusinessProfile(body) {
    const errors = [];
    const data = body || {};

    const businessName = validateNonEmptyString(data.businessName, "Business name", errors);
    const ownerName = validateNonEmptyString(data.ownerName, "Owner name", errors);
    const registrationNumber = validateNonEmptyString(
        data.registrationNumber,
        "Business registration number",
        errors
    );
    const businessType = validateNonEmptyString(data.businessType, "Business type", errors);
    const industry = validateNonEmptyString(data.industry, "Industry", errors);
    const address = validateNonEmptyString(data.address, "Business address", errors);
    const state = validateNonEmptyString(data.state, "State", errors);
    const city = validateNonEmptyString(data.city, "City", errors);

    const establishmentYear = toOptionalNumber(data.establishmentYear);
    const currentYear = new Date().getFullYear();
    if (
        establishmentYear === null ||
        Number.isNaN(establishmentYear) ||
        !Number.isInteger(establishmentYear) ||
        establishmentYear < 1900 ||
        establishmentYear > currentYear
    ) {
        errors.push(`Establishment year must be an integer between 1900 and ${currentYear}.`);
    }

    const employeeCount = toOptionalNumber(data.employeeCount);
    if (
        employeeCount === null ||
        Number.isNaN(employeeCount) ||
        !Number.isInteger(employeeCount) ||
        employeeCount < 1 ||
        employeeCount > 1000000
    ) {
        errors.push("Number of employees must be at least 1.");
    }

    const phone = validateNonEmptyString(data.phone, "Contact phone", errors);
    if (phone && !/^[+\d\s()-]{7,20}$/.test(phone)) {
        errors.push("Contact phone format is invalid.");
    }

    const businessEmail = validateNonEmptyString(data.businessEmail, "Business email", errors);
    if (businessEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(businessEmail)) {
        errors.push("Business email format is invalid.");
    }

    const sanitized = {
        businessName,
        ownerName,
        registrationNumber,
        businessType,
        industry,
        address,
        state,
        city,
        establishmentYear,
        employeeCount,
        phone,
        businessEmail
    };

    const completedFields = Object.values(sanitized).filter(
        (v) => v !== null && v !== undefined && String(v).trim() !== ""
    ).length;
    const profileCompletion = Math.round((completedFields / Object.keys(sanitized).length) * 100);

    return {
        valid: errors.length === 0,
        errors,
        data: { ...sanitized, profileCompletion }
    };
}

function validateFinancialSubmission(body) {
    const errors = [];
    const data = body || {};

    const requiredNonNegative = [
        ["annualRevenue", "Annual revenue"],
        ["previousYearRevenue", "Previous year's revenue"],
        ["currentAssets", "Current assets"],
        ["totalAssets", "Total assets"],
        ["currentLiabilities", "Current liabilities"],
        ["totalLiabilities", "Total liabilities"],
        ["outstandingDebt", "Outstanding debt"],
        ["annualDebtRepayment", "Annual debt repayment obligations"],
        ["businessAgeYears", "Business age (years)"],
        ["employeeCount", "Employee count"]
    ];

    const requiredSignedNumbers = [
        ["netProfit", "Net profit"],
        ["operatingProfit", "Operating profit"],
        ["operatingCashFlow", "Operating cash flow"]
    ];

    const optionalNonNegative = [
        ["monthlyRevenue", "Monthly revenue"],
        ["existingLoansCount", "Existing loans count"],
        ["delayedPaymentsCount", "Delayed payments count"],
        ["requestedLoanAmount", "Requested loan amount"]
    ];

    const optionalSigned = [["monthlyCashFlow", "Monthly cash flow"]];

    const parsed = {};

    for (const [key, label] of requiredNonNegative) {
        const val = toOptionalNumber(data[key]);
        if (val === null) {
            errors.push(`${label} is required.`);
        } else if (Number.isNaN(val) || val < 0) {
            errors.push(`${label} must be a non-negative number.`);
        }
        parsed[key] = val;
    }

    for (const [key, label] of requiredSignedNumbers) {
        const val = toOptionalNumber(data[key]);
        if (val === null) {
            errors.push(`${label} is required.`);
        } else if (Number.isNaN(val)) {
            errors.push(`${label} must be a valid number.`);
        }
        parsed[key] = val;
    }

    for (const [key, label] of optionalNonNegative) {
        const val = toOptionalNumber(data[key]);
        if (val !== null && (Number.isNaN(val) || val < 0)) {
            errors.push(`${label} must be a non-negative number.`);
        }
        parsed[key] = val;
    }

    for (const [key, label] of optionalSigned) {
        const val = toOptionalNumber(data[key]);
        if (val !== null && Number.isNaN(val)) {
            errors.push(`${label} must be a valid number.`);
        }
        parsed[key] = val;
    }

    // Specific domain checks
    if (
        parsed.employeeCount !== null &&
        !Number.isNaN(parsed.employeeCount) &&
        parsed.employeeCount < 1
    ) {
        errors.push("Employee count must be at least 1.");
    }

    if (
        parsed.currentAssets !== null &&
        parsed.totalAssets !== null &&
        !Number.isNaN(parsed.currentAssets) &&
        !Number.isNaN(parsed.totalAssets) &&
        parsed.currentAssets > parsed.totalAssets
    ) {
        errors.push("Current assets cannot exceed total assets.");
    }

    if (
        parsed.currentLiabilities !== null &&
        parsed.totalLiabilities !== null &&
        !Number.isNaN(parsed.currentLiabilities) &&
        !Number.isNaN(parsed.totalLiabilities) &&
        parsed.currentLiabilities > parsed.totalLiabilities
    ) {
        errors.push("Current liabilities cannot exceed total liabilities.");
    }

    if (
        parsed.outstandingDebt !== null &&
        parsed.totalLiabilities !== null &&
        !Number.isNaN(parsed.outstandingDebt) &&
        !Number.isNaN(parsed.totalLiabilities) &&
        parsed.outstandingDebt > parsed.totalLiabilities
    ) {
        errors.push("Outstanding debt cannot exceed total liabilities.");
    }

    const industry = validateNonEmptyString(data.industry, "Industry", errors);
    const repaymentHistory = validateNonEmptyString(
        data.repaymentHistory,
        "Repayment history",
        errors
    );
    const validRepayment = ["on-time", "mostly-on-time", "delayed", "default"];
    if (repaymentHistory && !validRepayment.includes(repaymentHistory)) {
        errors.push(`Repayment history must be one of: ${validRepayment.join(", ")}.`);
    }

    const creditHistoryStatus = validateNonEmptyString(
        data.creditHistoryStatus,
        "Credit history status",
        errors
    );
    const validCreditHistory = ["excellent", "good", "average", "poor", "none"];
    if (creditHistoryStatus && !validCreditHistory.includes(creditHistoryStatus)) {
        errors.push(`Credit history status must be one of: ${validCreditHistory.join(", ")}.`);
    }

    const existingCreditObligations =
        typeof data.existingCreditObligations === "string"
            ? data.existingCreditObligations.trim()
            : "";

    return {
        valid: errors.length === 0,
        errors,
        data: {
            ...parsed,
            industry,
            repaymentHistory,
            creditHistoryStatus,
            existingCreditObligations
        }
    };
}

module.exports = {
    validateBusinessProfile,
    validateFinancialSubmission
};
