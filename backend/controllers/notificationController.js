const { createNotification } = require("../services/notificationService");

function createNotificationController({ repo }) {
    return {
        async list(req, res) {
            const notifications = await repo.getNotificationsByUser(req.user.uid);
            const unreadCount = notifications.filter((n) => !n.read).length;
            return res.json({ notifications, unreadCount });
        },

        async create(req, res) {
            const { title, message, type } = req.body || {};
            if (!title || !message) {
                return res.status(400).json({ error: "Notification title and message are required." });
            }
            const notification = await createNotification(repo, {
                userId: req.user.uid,
                type: type || "info",
                title: String(title).trim(),
                message: String(message).trim()
            });
            return res.status(201).json({ notification });
        },

        async markAsRead(req, res) {
            const existing = await repo.getNotificationById(req.params.id);
            if (!existing) {
                return res.status(404).json({ error: "Notification not found." });
            }
            if (existing.userId !== req.user.uid && req.user.role !== "admin") {
                return res.status(403).json({ error: "Forbidden." });
            }

            const updated = await repo.saveNotification(existing.id, {
                ...existing,
                read: true,
                readAt: new Date().toISOString()
            });
            return res.json({ notification: updated });
        },

        async markAllAsRead(req, res) {
            const notifications = await repo.getNotificationsByUser(req.user.uid);
            const now = new Date().toISOString();
            const unread = notifications.filter((n) => !n.read);

            await Promise.all(
                unread.map((n) =>
                    repo.saveNotification(n.id, {
                        ...n,
                        read: true,
                        readAt: now
                    })
                )
            );

            return res.json({ markedCount: unread.length });
        }
    };
}

module.exports = {
    createNotificationController
};
