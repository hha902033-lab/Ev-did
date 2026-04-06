const express = require('express');
const router = express.Router();
const { requireAuth, requireStaff } = require('../middleware/auth');
const { hasPermission } = require('../config/roles');

module.exports = function(pool) {

  // ===== LOA MAIN PAGE =====
  router.get('/loa', requireAuth, requireStaff, async (req, res) => {
    const canApprove = hasPermission(req.session.user.role, 'Approve LOA');
    try {
      // User's own LOAs
      const myLoas = await pool.query(
        `SELECT lr.*, u.username as reviewer_name FROM loa_requests lr
         LEFT JOIN users u ON u.id = lr.reviewed_by
         WHERE lr.user_id = $1 ORDER BY lr.created_at DESC`,
        [req.session.user.id]
      );

      // All pending LOAs (for admins)
      let allLoas = [];
      if (canApprove) {
        const allResult = await pool.query(
          `SELECT lr.*, u.username as requester, rev.username as reviewer_name
           FROM loa_requests lr
           JOIN users u ON u.id = lr.user_id
           LEFT JOIN users rev ON rev.id = lr.reviewed_by
           ORDER BY
             CASE lr.status WHEN 'Pending' THEN 0 ELSE 1 END,
             lr.created_at DESC
           LIMIT 50`
        );
        allLoas = allResult.rows;
      }

      res.render('pages/loa', {
        title: 'Leave of Absence',
        user: req.session.user,
        myLoas: myLoas.rows,
        allLoas,
        canApprove,
        success: req.query.success || null,
        error: req.query.error || null
      });
    } catch (err) {
      console.error('LOA error:', err);
      res.status(500).render('pages/error', { title: 'Error', code: 500, message: 'Failed to load LOA page.', user: req.session.user });
    }
  });

  // ===== SUBMIT LOA REQUEST =====
  router.post('/loa', requireAuth, requireStaff, async (req, res) => {
    const { reason, start_date, end_date } = req.body;
    if (!reason || !start_date || !end_date) {
      return res.redirect('/loa?error=All fields are required.');
    }
    if (new Date(end_date) <= new Date(start_date)) {
      return res.redirect('/loa?error=End date must be after start date.');
    }
    try {
      await pool.query(
        'INSERT INTO loa_requests (user_id, reason, start_date, end_date) VALUES ($1, $2, $3, $4)',
        [req.session.user.id, reason, start_date, end_date]
      );
      // Alert admins
      await pool.query(
        'INSERT INTO admin_alerts (alert_type, message) VALUES ($1, $2)',
        ['loa_request', `${req.session.user.username} submitted an LOA request (${start_date} to ${end_date}).`]
      );
      await pool.query(
        'INSERT INTO audit_log (user_id, action, target_type, details) VALUES ($1, $2, $3, $4)',
        [req.session.user.id, 'loa_submit', 'loa', JSON.stringify({ start_date, end_date })]
      );
      res.redirect('/loa?success=LOA request submitted.');
    } catch (err) {
      console.error('LOA submit error:', err);
      res.redirect('/loa?error=Failed to submit request.');
    }
  });

  // ===== LOA DETAIL PAGE =====
  router.get('/loa/:id', requireAuth, requireStaff, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT lr.*, u.username as requester, u.role as requester_role, u.discord_username,
                rev.username as reviewer_name
         FROM loa_requests lr
         JOIN users u ON u.id = lr.user_id
         LEFT JOIN users rev ON rev.id = lr.reviewed_by
         WHERE lr.id = $1`,
        [req.params.id]
      );
      if (result.rows.length === 0) {
        return res.status(404).render('pages/error', { title: 'Not Found', code: 404, message: 'LOA request not found.', user: req.session.user });
      }
      const loa = result.rows[0];
      // Allow viewing if it's your own or you can approve
      if (loa.user_id !== req.session.user.id && !hasPermission(req.session.user.role, 'Approve LOA')) {
        return res.status(403).render('pages/error', { title: 'Forbidden', code: 403, message: 'Access denied.', user: req.session.user });
      }

      res.render('pages/loa-detail', {
        title: `LOA #${loa.id}`,
        user: req.session.user,
        loa,
        canApprove: hasPermission(req.session.user.role, 'Approve LOA'),
        breadcrumbs: [
          { label: 'LOA', href: '/loa' },
          { label: `Request #${loa.id}` }
        ],
        success: req.query.success || null,
        error: req.query.error || null
      });
    } catch (err) {
      console.error('LOA detail error:', err);
      res.status(500).render('pages/error', { title: 'Error', code: 500, message: 'Failed to load LOA.', user: req.session.user });
    }
  });

  // ===== APPROVE / DENY LOA =====
  router.post('/loa/:id/review', requireAuth, async (req, res) => {
    if (!hasPermission(req.session.user.role, 'Approve LOA')) {
      return res.redirect(`/loa/${req.params.id}?error=Permission denied.`);
    }
    const { action, notes } = req.body;
    const status = action === 'approve' ? 'Approved' : 'Denied';

    try {
      await pool.query(
        'UPDATE loa_requests SET status = $1, reviewed_by = $2, reviewed_at = NOW(), notes = $3 WHERE id = $4',
        [status, req.session.user.id, notes || null, req.params.id]
      );

      // Get the LOA to notify user
      const loaResult = await pool.query('SELECT user_id, start_date, end_date FROM loa_requests WHERE id = $1', [req.params.id]);
      const loa = loaResult.rows[0];

      await pool.query(
        'INSERT INTO notifications (user_id, type, title, message, link) VALUES ($1, $2, $3, $4, $5)',
        [loa.user_id, 'loa_review', `LOA ${status}`,
         `Your LOA request (${loa.start_date} to ${loa.end_date}) has been ${status.toLowerCase()}.${notes ? ' Notes: ' + notes : ''}`,
         `/loa/${req.params.id}`]
      );

      await pool.query(
        'INSERT INTO audit_log (user_id, action, target_type, target_id, details) VALUES ($1, $2, $3, $4, $5)',
        [req.session.user.id, `loa_${action}`, 'loa', req.params.id, JSON.stringify({ status, notes })]
      );

      res.redirect(`/loa/${req.params.id}?success=LOA ${status.toLowerCase()}.`);
    } catch (err) {
      console.error('LOA review error:', err);
      res.redirect(`/loa/${req.params.id}?error=Failed to review LOA.`);
    }
  });

  return router;
};
