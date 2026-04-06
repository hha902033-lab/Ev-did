const express = require('express');
const router = express.Router();
const { requireAuth, requireStaff } = require('../middleware/auth');

module.exports = function(pool) {

  router.get('/audit-log', requireAuth, requireStaff, async (req, res) => {
    const filter = req.query.filter || 'all';
    const q = req.query.q || '';
    const page = parseInt(req.query.page) || 1;
    const limit = 40;
    const offset = (page - 1) * limit;

    try {
      let results = [];
      let total = 0;

      if (filter === 'mod_actions' || filter === 'all') {
        const r = await pool.query(
          `SELECT id, 'mod_action' as log_type, action_type as action, target_username as target, moderator as actor, reason as detail, created_at
           FROM mod_actions ORDER BY created_at DESC LIMIT 100`
        );
        results = results.concat(r.rows);
      }
      if (filter === 'audit_events' || filter === 'all') {
        const r = await pool.query(
          `SELECT id, 'discord_event' as log_type, event_type as action, target_username as target, executor_username as actor,
                  details::text as detail, created_at
           FROM discord_audit_events ORDER BY created_at DESC LIMIT 100`
        );
        results = results.concat(r.rows);
      }
      if (filter === 'role_changes' || filter === 'all') {
        const r = await pool.query(
          `SELECT al.id, 'role_change' as log_type, al.action, u.username as actor,
                  al.details::text as detail, al.created_at,
                  NULL as target
           FROM audit_log al LEFT JOIN users u ON u.id = al.user_id
           WHERE al.action = 'role_change'
           ORDER BY al.created_at DESC LIMIT 100`
        );
        results = results.concat(r.rows);
      }
      if (filter === 'user_activity' || filter === 'all') {
        const r = await pool.query(
          `SELECT al.id, 'user_activity' as log_type, al.action, u.username as actor,
                  al.details::text as detail, al.created_at,
                  NULL as target
           FROM audit_log al LEFT JOIN users u ON u.id = al.user_id
           WHERE al.action IN ('login', 'profile_update', 'quiz_completed')
           ORDER BY al.created_at DESC LIMIT 100`
        );
        results = results.concat(r.rows);
      }
      if (filter === 'settings' || filter === 'all') {
        const r = await pool.query(
          `SELECT al.id, 'setting' as log_type, al.action, u.username as actor,
                  al.details::text as detail, al.created_at,
                  NULL as target
           FROM audit_log al LEFT JOIN users u ON u.id = al.user_id
           WHERE al.action IN ('settings_update', 'setup_complete', 'handbook_section_create', 'handbook_section_update',
                               'handbook_section_delete', 'handbook_subsection_create', 'handbook_subsection_update',
                               'handbook_subsection_delete', 'quiz_create', 'loa_submit', 'loa_approve', 'loa_deny',
                               'strike_issued', 'strike_removed', 'case_create', 'case_status', 'mod_action_update')
           ORDER BY al.created_at DESC LIMIT 100`
        );
        results = results.concat(r.rows);
      }

      // Sort combined results
      results.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

      // Search filter
      if (q.trim()) {
        const ql = q.trim().toLowerCase();
        results = results.filter(r =>
          (r.action || '').toLowerCase().includes(ql) ||
          (r.target || '').toLowerCase().includes(ql) ||
          (r.actor || '').toLowerCase().includes(ql) ||
          (r.detail || '').toLowerCase().includes(ql)
        );
      }

      total = results.length;
      results = results.slice(offset, offset + limit);

      res.render('pages/audit-log', {
        title: 'Audit Log',
        user: req.session.user,
        results,
        filter,
        query: q,
        page,
        totalPages: Math.ceil(total / limit),
        total
      });
    } catch (err) {
      console.error('Audit log error:', err);
      res.status(500).render('pages/error', { title: 'Error', code: 500, message: 'Failed to load audit log.', user: req.session.user });
    }
  });

  return router;
};
