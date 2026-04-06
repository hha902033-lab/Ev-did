const express = require('express');
const router = express.Router();
const { requireAuth, requireStaff } = require('../middleware/auth');
const { hasPermission } = require('../config/roles');

module.exports = function(pool) {

  // ===== CASE LIST =====
  router.get('/cases', requireAuth, requireStaff, async (req, res) => {
    const status = req.query.status || '';
    const canManage = hasPermission(req.session.user.role, 'Manage Cases');
    try {
      let where = '';
      let params = [];
      if (status) {
        where = 'WHERE c.status = $1';
        params = [status];
      }
      const result = await pool.query(
        `SELECT c.*, u.username as creator, a.username as assignee
         FROM cases c
         LEFT JOIN users u ON u.id = c.created_by
         LEFT JOIN users a ON a.id = c.assigned_to
         ${where}
         ORDER BY
           CASE c.status WHEN 'Open' THEN 0 WHEN 'Investigating' THEN 1 WHEN 'Resolved' THEN 2 ELSE 3 END,
           c.updated_at DESC`,
        params
      );
      res.render('pages/cases', {
        title: 'Cases',
        user: req.session.user,
        cases: result.rows,
        statusFilter: status,
        canManage
      });
    } catch (err) {
      console.error('Cases error:', err);
      res.status(500).render('pages/error', { title: 'Error', code: 500, message: 'Failed to load cases.', user: req.session.user });
    }
  });

  // ===== CREATE CASE =====
  router.get('/cases/new', requireAuth, requireStaff, async (req, res) => {
    if (!hasPermission(req.session.user.role, 'Manage Cases')) {
      return res.status(403).render('pages/error', { title: 'Forbidden', code: 403, message: 'Permission denied.', user: req.session.user });
    }
    const staff = await pool.query("SELECT id, username FROM users WHERE status = 'Active' AND role != 'Member' ORDER BY username");
    res.render('pages/case-new', {
      title: 'New Case',
      user: req.session.user,
      staff: staff.rows,
      breadcrumbs: [{ label: 'Cases', href: '/cases' }, { label: 'New Case' }]
    });
  });

  router.post('/cases/new', requireAuth, requireStaff, async (req, res) => {
    if (!hasPermission(req.session.user.role, 'Manage Cases')) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { title, description, target_discord_id, target_username, assigned_to } = req.body;
    if (!title) return res.redirect('/cases/new?error=Title required');

    try {
      const result = await pool.query(
        `INSERT INTO cases (title, description, target_discord_id, target_username, created_by, assigned_to)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [title, description || null, target_discord_id || null, target_username || null,
         req.session.user.id, assigned_to || null]
      );
      await pool.query(
        'INSERT INTO audit_log (user_id, action, target_type, target_id, details) VALUES ($1, $2, $3, $4, $5)',
        [req.session.user.id, 'case_create', 'case', result.rows[0].id, JSON.stringify({ title })]
      );
      res.redirect(`/cases/${result.rows[0].id}`);
    } catch (err) {
      console.error('Create case error:', err);
      res.redirect('/cases/new?error=Failed to create case');
    }
  });

  // ===== CASE DETAIL =====
  router.get('/cases/:id', requireAuth, requireStaff, async (req, res) => {
    try {
      const caseResult = await pool.query(
        `SELECT c.*, u.username as creator, a.username as assignee
         FROM cases c
         LEFT JOIN users u ON u.id = c.created_by
         LEFT JOIN users a ON a.id = c.assigned_to
         WHERE c.id = $1`,
        [req.params.id]
      );
      if (caseResult.rows.length === 0) {
        return res.status(404).render('pages/error', { title: 'Not Found', code: 404, message: 'Case not found.', user: req.session.user });
      }
      const caseData = caseResult.rows[0];

      // Linked mod actions
      const linkedActions = await pool.query(
        'SELECT * FROM mod_actions WHERE case_id = $1 ORDER BY created_at DESC',
        [req.params.id]
      );

      // Unlinked actions on same target
      let unlinkActions = [];
      if (caseData.target_discord_id) {
        const unlinkedResult = await pool.query(
          'SELECT * FROM mod_actions WHERE target_discord_id = $1 AND (case_id IS NULL OR case_id != $2) ORDER BY created_at DESC LIMIT 20',
          [caseData.target_discord_id, req.params.id]
        );
        unlinkActions = unlinkedResult.rows;
      }

      // Comments
      const comments = await pool.query(
        `SELECT cc.*, u.username FROM case_comments cc
         JOIN users u ON u.id = cc.user_id
         WHERE cc.case_id = $1 ORDER BY cc.created_at ASC`,
        [req.params.id]
      );

      // Staff list for assignment
      const staff = await pool.query("SELECT id, username FROM users WHERE status = 'Active' AND role != 'Member' ORDER BY username");

      const canManage = hasPermission(req.session.user.role, 'Manage Cases');

      res.render('pages/case-detail', {
        title: `Case #${caseData.id}`,
        user: req.session.user,
        caseData,
        linkedActions: linkedActions.rows,
        unlinkActions,
        comments: comments.rows,
        staff: staff.rows,
        canManage,
        breadcrumbs: [
          { label: 'Cases', href: '/cases' },
          { label: `#${caseData.id} ${caseData.title}` }
        ],
        success: req.query.success || null,
        error: req.query.error || null
      });
    } catch (err) {
      console.error('Case detail error:', err);
      res.status(500).render('pages/error', { title: 'Error', code: 500, message: 'Failed to load case.', user: req.session.user });
    }
  });

  // ===== CASE STATUS CHANGE =====
  router.post('/cases/:id/status', requireAuth, async (req, res) => {
    if (!hasPermission(req.session.user.role, 'Manage Cases')) return res.redirect(`/cases/${req.params.id}?error=Permission denied.`);
    const { status } = req.body;
    const valid = ['Open', 'Investigating', 'Resolved', 'Closed'];
    if (!valid.includes(status)) return res.redirect(`/cases/${req.params.id}?error=Invalid status.`);
    try {
      await pool.query('UPDATE cases SET status = $1, updated_at = NOW() WHERE id = $2', [status, req.params.id]);
      await pool.query(
        'INSERT INTO audit_log (user_id, action, target_type, target_id, details) VALUES ($1, $2, $3, $4, $5)',
        [req.session.user.id, 'case_status', 'case', req.params.id, JSON.stringify({ status })]
      );
      res.redirect(`/cases/${req.params.id}?success=Status updated to ${status}.`);
    } catch (err) { res.redirect(`/cases/${req.params.id}?error=Failed.`); }
  });

  // ===== CASE ASSIGN =====
  router.post('/cases/:id/assign', requireAuth, async (req, res) => {
    if (!hasPermission(req.session.user.role, 'Manage Cases')) return res.redirect(`/cases/${req.params.id}?error=Permission denied.`);
    try {
      await pool.query('UPDATE cases SET assigned_to = $1, updated_at = NOW() WHERE id = $2', [req.body.assigned_to || null, req.params.id]);
      res.redirect(`/cases/${req.params.id}?success=Assigned.`);
    } catch (err) { res.redirect(`/cases/${req.params.id}?error=Failed.`); }
  });

  // ===== CASE COMMENT =====
  router.post('/cases/:id/comment', requireAuth, requireStaff, async (req, res) => {
    const { content, evidence_url } = req.body;
    if (!content || !content.trim()) return res.redirect(`/cases/${req.params.id}?error=Comment cannot be empty.`);
    try {
      await pool.query(
        'INSERT INTO case_comments (case_id, user_id, content, evidence_url) VALUES ($1, $2, $3, $4)',
        [req.params.id, req.session.user.id, content.trim(), evidence_url || null]
      );
      await pool.query('UPDATE cases SET updated_at = NOW() WHERE id = $1', [req.params.id]);
      res.redirect(`/cases/${req.params.id}?success=Comment added.`);
    } catch (err) { res.redirect(`/cases/${req.params.id}?error=Failed to add comment.`); }
  });

  // ===== LINK ACTION TO CASE =====
  router.post('/cases/:id/link-action', requireAuth, async (req, res) => {
    if (!hasPermission(req.session.user.role, 'Manage Cases')) return res.redirect(`/cases/${req.params.id}?error=Permission denied.`);
    try {
      await pool.query('UPDATE mod_actions SET case_id = $1 WHERE id = $2', [req.params.id, req.body.action_id]);
      await pool.query('UPDATE cases SET updated_at = NOW() WHERE id = $1', [req.params.id]);
      res.redirect(`/cases/${req.params.id}?success=Action linked.`);
    } catch (err) { res.redirect(`/cases/${req.params.id}?error=Failed to link.`); }
  });

  return router;
};
