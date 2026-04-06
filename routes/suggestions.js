const express = require('express');
const router = express.Router();
const { requireAuth, requireStaff } = require('../middleware/auth');
const { hasPermission, getRoleLevel } = require('../config/roles');

module.exports = function(pool) {

  router.get('/suggestions', requireAuth, requireStaff, async (req, res) => {
    const isAdmin = getRoleLevel(req.session.user.role) >= 7;
    try {
      let result;
      if (isAdmin) {
        result = await pool.query(
          `SELECT s.*, u.username as submitter, r.username as reviewer_name
           FROM suggestions s JOIN users u ON u.id = s.user_id LEFT JOIN users r ON r.id = s.reviewed_by
           ORDER BY CASE s.status WHEN 'Pending' THEN 0 ELSE 1 END, s.created_at DESC LIMIT 50`
        );
      } else {
        result = await pool.query(
          `SELECT s.*, u.username as submitter FROM suggestions s JOIN users u ON u.id = s.user_id
           ORDER BY s.created_at DESC LIMIT 50`
        );
      }
      res.render('pages/suggestions', {
        title: 'Suggestions',
        user: req.session.user,
        suggestions: result.rows,
        isAdmin
      });
    } catch (err) {
      console.error('Suggestions error:', err);
      res.status(500).render('pages/error', { title: 'Error', code: 500, message: 'Failed to load suggestions.', user: req.session.user });
    }
  });

  // Submit suggestion
  router.post('/suggestions', requireAuth, requireStaff, async (req, res) => {
    const { title, description } = req.body;
    if (!title || !description) return res.redirect('/suggestions?error=Title and description required');
    try {
      await pool.query(
        'INSERT INTO suggestions (user_id, title, description) VALUES ($1, $2, $3)',
        [req.session.user.id, title, description]
      );
      res.redirect('/suggestions?success=Suggestion submitted!');
    } catch (err) {
      res.redirect('/suggestions?error=Failed to submit');
    }
  });

  // Review suggestion (admin)
  router.post('/suggestions/:id/review', requireAuth, async (req, res) => {
    if (getRoleLevel(req.session.user.role) < 7) return res.redirect('/suggestions');
    const { action, admin_response } = req.body;
    const status = action === 'approve' ? 'Approved' : 'Denied';
    try {
      await pool.query(
        'UPDATE suggestions SET status = $1, admin_response = $2, reviewed_by = $3 WHERE id = $4',
        [status, admin_response || null, req.session.user.id, req.params.id]
      );
      // Notify submitter
      const sug = await pool.query('SELECT user_id, title FROM suggestions WHERE id = $1', [req.params.id]);
      if (sug.rows.length > 0) {
        await pool.query(
          'INSERT INTO notifications (user_id, type, title, message, link) VALUES ($1, $2, $3, $4, $5)',
          [sug.rows[0].user_id, 'suggestion', `Suggestion ${status}`,
           `Your suggestion "${sug.rows[0].title}" was ${status.toLowerCase()}.${admin_response ? ' Response: ' + admin_response : ''}`,
           '/suggestions']
        );
      }
      res.redirect('/suggestions');
    } catch (err) {
      res.redirect('/suggestions');
    }
  });

  return router;
};
