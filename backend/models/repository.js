const { initFirebase } = require("../config/firebase");

/**
 * In-memory store strictly for non-production local testing when
 * USE_DEV_MEMORY_STORE=true or automated test injection is used.
 */
function createMemoryStore() {
    const tables = {
        users: new Map(),
        businesses: new Map(),
        financial_records: new Map(),
        credit_assessments: new Map(),
        credit_scores: new Map(),
        recommendations: new Map(),
        notifications: new Map()
    };

    const listCollection = (name, filterFn = null) => {
        const items = Array.from(tables[name].values());
        return filterFn ? items.filter(filterFn) : items;
    };

    return {
        isMemoryStore: true,
        async getDoc(col, id) {
            return tables[col].get(id) || null;
        },
        async setDoc(col, id, data, merge = true) {
            const existing = tables[col].get(id) || {};
            const next = merge ? { ...existing, ...data, id } : { ...data, id };
            tables[col].set(id, next);
            return next;
        },
        async queryByField(col, field, value) {
            return listCollection(col, (item) => item[field] === value);
        },
        async getAll(col) {
            return listCollection(col);
        }
    };
}

function createFirestoreStore(db) {
    return {
        isMemoryStore: false,
        async getDoc(col, id) {
            const snap = await db.collection(col).doc(id).get();
            if (!snap.exists) return null;
            return { id: snap.id, ...snap.data() };
        },
        async setDoc(col, id, data, merge = true) {
            const ref = db.collection(col).doc(id);
            await ref.set({ ...data, id }, { merge });
            const snap = await ref.get();
            return { id: snap.id, ...snap.data() };
        },
        async queryByField(col, field, value) {
            const snap = await db.collection(col).where(field, "==", value).get();
            return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        },
        async getAll(col) {
            const snap = await db.collection(col).get();
            return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        }
    };
}

let sharedMemoryStore = null;

function getStore(injectedStore = null) {
    if (injectedStore) return injectedStore;

    const { db } = initFirebase();
    if (db) {
        return createFirestoreStore(db);
    }

    const canUseDevMemory =
        process.env.NODE_ENV !== "production" &&
        process.env.USE_DEV_MEMORY_STORE === "true";

    if (canUseDevMemory) {
        if (!sharedMemoryStore) {
            sharedMemoryStore = createMemoryStore();
        }
        return sharedMemoryStore;
    }

    const err = new Error(
        "Firestore Admin SDK is not configured. Provide serviceAccountKey.json (or FIREBASE_SERVICE_ACCOUNT_JSON) or set USE_DEV_MEMORY_STORE=true for local non-production testing."
    );
    err.status = 503;
    err.code = "FIRESTORE_NOT_CONFIGURED";
    throw err;
}

function sortByDateDesc(items, field = "createdAt") {
    return [...items].sort((a, b) => {
        const ta = new Date(a[field] || 0).getTime();
        const tb = new Date(b[field] || 0).getTime();
        return tb - ta;
    });
}

function createRepository(injectedStore = null) {
    const store = () => getStore(injectedStore);

    return {
        get storeType() {
            return store().isMemoryStore ? "dev-memory" : "firestore";
        },

        // Users
        getUserById: (uid) => store().getDoc("users", uid),
        saveUser: (uid, data) => store().setDoc("users", uid, data, true),
        getAllUsers: async () => sortByDateDesc(await store().getAll("users"), "createdAt"),

        // Businesses (1:1 primary business doc keyed by businessId, queried by ownerId)
        getBusinessById: (businessId) => store().getDoc("businesses", businessId),
        getBusinessByOwner: async (ownerId) => {
            const list = await store().queryByField("businesses", "ownerId", ownerId);
            return list[0] || null;
        },
        saveBusiness: (businessId, data) => store().setDoc("businesses", businessId, data, true),
        getAllBusinesses: async () =>
            sortByDateDesc(await store().getAll("businesses"), "updatedAt"),

        // Financial Records
        saveFinancialRecord: (id, data) =>
            store().setDoc("financial_records", id, data, false),
        getFinancialRecordById: (id) => store().getDoc("financial_records", id),
        getFinancialRecordsByUser: async (userId) =>
            sortByDateDesc(
                await store().queryByField("financial_records", "userId", userId),
                "createdAt"
            ),

        // Credit Assessments
        saveAssessment: (id, data) =>
            store().setDoc("credit_assessments", id, data, false),
        getAssessmentById: (id) => store().getDoc("credit_assessments", id),
        getAssessmentsByUser: async (userId) =>
            sortByDateDesc(
                await store().queryByField("credit_assessments", "userId", userId),
                "createdAt"
            ),
        getAllAssessments: async () =>
            sortByDateDesc(await store().getAll("credit_assessments"), "createdAt"),

        // Credit Scores
        saveCreditScore: (id, data) => store().setDoc("credit_scores", id, data, false),
        getCreditScoresByUser: async (userId) =>
            sortByDateDesc(
                await store().queryByField("credit_scores", "userId", userId),
                "createdAt"
            ),

        // Recommendations
        saveRecommendationBatch: (id, data) =>
            store().setDoc("recommendations", id, data, false),
        getRecommendationsByUser: async (userId) =>
            sortByDateDesc(
                await store().queryByField("recommendations", "userId", userId),
                "createdAt"
            ),

        // Notifications
        saveNotification: (id, data) => store().setDoc("notifications", id, data, true),
        getNotificationById: (id) => store().getDoc("notifications", id),
        getNotificationsByUser: async (userId) =>
            sortByDateDesc(
                await store().queryByField("notifications", "userId", userId),
                "createdAt"
            )
    };
}

module.exports = {
    createRepository,
    createMemoryStore
};
