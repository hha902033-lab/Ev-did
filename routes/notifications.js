const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');

module.exports = function(pool) {

  // Get notifications
  router.get('/api/notifications', requireAuth, async (req, res) => {
    try {
      const result = await pool.query(
        'SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20',
        [req.session.user.id]
      );
      const unreadCount = await pool.query(
        'SELECT COUNT(*) FROM notifications WHERE user_id = $1 AND is_read = false',
        [req.session.user.id]
      );
      res.json({ notifications: result.rows, unread: parseInt(unreadCount.rows[0].count) });
    } catch (err) {
      res.status(500).json({ error: 'Failed to fetch notifications' });
    }
  });

  // Mark notification as read
  router.post('/api/notifications/read', requireAuth, async (req, res) => {
    try {
      if (req.body.all) {
        await pool.query('UPDATE notifications SET is_read = true WHERE user_id = $1', [req.session.user.id]);
      } else if (req.body.id) {
        await pool.query('UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2', [req.body.id, req.session.user.id]);
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: 'Failed to update notification' });
    }
  });

  return router;
};
