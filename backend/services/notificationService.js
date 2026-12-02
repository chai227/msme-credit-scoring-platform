const crypto = require("crypto");

function newId(prefix = "ntf") {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
}

async function createNotification(repo, { userId, type, title, message, metadata = {} }) {
    const id = newId("ntf");
    const record = {
        id,
        userId,
        type: type || "info",
        title,
        message,
        metadata,
        read: false,
        createdAt: new Date().toISOString()
    };
    return repo.saveNotification(id, record);
}

module.exports = {
    createNotification
};
