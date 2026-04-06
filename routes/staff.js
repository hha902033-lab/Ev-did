const express = require('express');
const router = express.Router();
const { requireAuth, requireStaff } = require('../middleware/auth');
const { ROLES, PERMISSIONS, getRoleLevel, getRoleByName, hasPermission, canViewStaff } = require('../config/roles');

module.exports = function(pool) {

  // ===== STAFF DATABASE GRID =====
  router.get('/staff', requireAuth, requireStaff, async (req, res) => {
    const userLevel = getRoleLevel(req.session.user.role);
    try {
      const result = await pool.query(
        `SELECT id, username, discord_username, role, status, primary_department, secondary_department,
                avatar_url, custom_avatar, is_online, pronouns, hire_date, strike_count, warning_count
         FROM users WHERE status = 'Active' AND role != 'Member'
         ORDER BY 
           CASE role
             WHEN 'Host' THEN 13 WHEN 'Community Director' THEN 12 WHEN 'Community Manager' THEN 11
             WHEN 'Community Advisor' THEN 10 WHEN 'Head Administrator' THEN 9 WHEN 'Senior Administrator' THEN 8
             WHEN 'Junior Administrator' THEN 7 WHEN 'Intern Administrator' THEN 6 WHEN 'Lead Staff' THEN 5
             WHEN 'Senior Staff' THEN 4 WHEN 'Junior Staff' THEN 3 WHEN 'Staff Intern' THEN 2
             WHEN 'Trial Staff' THEN 1 ELSE 0
           END DESC, username`
      );
      // Filter by visibility
      const staff = result.rows.filter(s => userLevel >= getRoleLevel(s.role));

      res.render('pages/staff', {
        title: 'Staff Database',
        user: req.session.user,
        staff,
        ROLES
      });
    } catch (err) {
      console.error('Staff list error:', err);
      res.status(500).render('pages/error', { title: 'Error', code: 500, message: 'Failed to load staff.', user: req.session.user });
    }
  });

  // ===== STAFF PROFILE =====
  router.get('/staff/:id', requireAuth, requireStaff, async (req, res) => {
    try {
      const userResult = await pool.query('SELECT * FROM users WHERE id = $1', [req.params.id]);
      if (userResult.rows.length === 0) {
        return res.status(404).render('pages/error', { title: 'Not Found', code: 404, message: 'Staff member not found.', user: req.session.user });
      }
      const profile = userResult.rows[0];

      // Visibility check
      if (!canViewStaff(req.session.user.role, profile.role)) {
        return res.status(403).render('pages/error', { title: 'Access Denied', code: 403, message: 'You cannot view this staff member\'s profile.', user: req.session.user });
      }

      // Active strikes
      const strikes = await pool.query(
        `SELECT s.*, u.username as issued_by_name FROM strikes s
         LEFT JOIN users u ON u.id = s.issued_by
         WHERE s.user_id = $1 AND s.is_active = true
         ORDER BY s.created_at DESC`,
        [req.params.id]
      );

      // All strikes (including inactive)
      const allStrikes = await pool.query(
        `SELECT s.*, u.username as issued_by_name FROM strikes s
         LEFT JOIN users u ON u.id = s.issued_by
         WHERE s.user_id = $1 ORDER BY s.created_at DESC`,
        [req.params.id]
      );

      // Mod actions targeting this user (by discord_id)
      let modActions = [];
      if (profile.discord_id) {
        const maResult = await pool.query(
          `SELECT * FROM mod_actions WHERE target_discord_id = $1 ORDER BY created_at DESC LIMIT 50`,
          [profile.discord_id]
        );
        modActions = maResult.rows;
      }

      // LOA history
      const loaResult = await pool.query(
        `SELECT lr.*, u.username as reviewer_name FROM loa_requests lr
         LEFT JOIN users u ON u.id = lr.reviewed_by
         WHERE lr.user_id = $1 ORDER BY lr.created_at DESC`,
        [req.params.id]
      );

      // Login history (last 20)
      const loginResult = await pool.query(
        'SELECT login_at FROM login_log WHERE user_id = $1 ORDER BY login_at DESC LIMIT 20',
        [req.params.id]
      );

      // Task completion (last 7 days)
      const taskResult = await pool.query(
        `SELECT completed_date, COUNT(*) as count FROM daily_task_completions
         WHERE user_id = $1 AND completed_date >= CURRENT_DATE - INTERVAL '7 days'
         GROUP BY completed_date ORDER BY completed_date DESC`,
        [req.params.id]
      );

      const roleInfo = getRoleByName(profile.role);
      const canIssueStrike = hasPermission(req.session.user.role, 'Issue Strikes');
      const canChangeRole = hasPermission(req.session.user.role, 'Set Roles');
      const canRemoveStrike = hasPermission(req.session.user.role, 'Issue Strikes');

      res.render('pages/staff-profile', {
        title: profile.username,
        user: req.session.user,
        profile,
        roleInfo,
        strikes: strikes.rows,
        allStrikes: allStrikes.rows,
        modActions,
        loaHistory: loaResult.rows,
        logins: loginResult.rows,
        taskHistory: taskResult.rows,
        canIssueStrike,
        canChangeRole,
        canRemoveStrike,
        ROLES,
        breadcrumbs: [
          { label: 'Staff', href: '/staff' },
          { label: profile.username }
        ],
        success: req.query.success || null,
        error: req.query.error || null
      });
    } catch (err) {
      console.error('Staff profile error:', err);
      res.status(500).render('pages/error', { title: 'Error', code: 500, message: 'Failed to load profile.', user: req.session.user });
    }
  });

  // ===== ISSUE STRIKE =====
  router.post('/staff/:id/strike', requireAuth, async (req, res) => {
    if (!hasPermission(req.session.user.role, 'Issue Strikes')) {
      return res.redirect(`/staff/${req.params.id}?error=You do not have permission to issue strikes.`);
    }
    const { reason, expires_at } = req.body;
    if (!reason) return res.redirect(`/staff/${req.params.id}?error=Reason is required.`);

    try {
      await pool.query(
        'INSERT INTO strikes (user_id, issued_by, reason, expires_at) VALUES ($1, $2, $3, $4)',
        [req.params.id, req.session.user.id, reason, expires_at || null]
      );

      // Update strike count
      await pool.query(
        'UPDATE users SET strike_count = (SELECT COUNT(*) FROM strikes WHERE user_id = $1 AND is_active = true) WHERE id = $1',
        [req.params.id]
      );

      // Get updated count
      const countResult = await pool.query('SELECT strike_count FROM users WHERE id = $1', [req.params.id]);
      const strikeCount = countResult.rows[0].strike_count;

      // Notify the user
      await pool.query(
        'INSERT INTO notifications (user_id, type, title, message, link) VALUES ($1, $2, $3, $4, $5)',
        [req.params.id, 'strike', 'Strike Issued', `You received a strike: ${reason}`, `/staff/${req.params.id}`]
      );

      // 3-strike threshold alert
      if (strikeCount >= 3) {
        const targetUser = await pool.query('SELECT username FROM users WHERE id = $1', [req.params.id]);
        await pool.query(
          'INSERT INTO admin_alerts (alert_type, message, related_id) VALUES ($1, $2, $3)',
          ['strike_threshold', `${targetUser.rows[0].username} has reached ${strikeCount} active strikes!`, parseInt(req.params.id)]
        );
      }

      // Audit log
      await pool.query(
        'INSERT INTO audit_log (user_id, action, target_type, target_id, details) VALUES ($1, $2, $3, $4, $5)',
        [req.session.user.id, 'strike_issued', 'user', req.params.id, JSON.stringify({ reason, expires_at })]
      );

      res.redirect(`/staff/${req.params.id}?success=Strike issued.`);
    } catch (err) {
      console.error('Strike error:', err);
      res.redirect(`/staff/${req.params.id}?error=Failed to issue strike.`);
    }
  });

  // ===== REMOVE STRIKE =====
  router.post('/staff/:id/strike/:strikeId/remove', requireAuth, async (req, res) => {
    if (!hasPermission(req.session.user.role, 'Issue Strikes')) {
      return res.redirect(`/staff/${req.params.id}?error=Permission denied.`);
    }
    try {
      await pool.query('UPDATE strikes SET is_active = false WHERE id = $1', [req.params.strikeId]);
      await pool.query(
        'UPDATE users SET strike_count = (SELECT COUNT(*) FROM strikes WHERE user_id = $1 AND is_active = true) WHERE id = $1',
        [req.params.id]
      );
      await pool.query(
        'INSERT INTO audit_log (user_id, action, target_type, target_id, details) VALUES ($1, $2, $3, $4, $5)',
        [req.session.user.id, 'strike_removed', 'strike', req.params.strikeId, JSON.stringify({ user_id: req.params.id })]
      );
      res.redirect(`/staff/${req.params.id}?success=Strike removed.`);
    } catch (err) {
      res.redirect(`/staff/${req.params.id}?error=Failed to remove strike.`);
    }
  });

  // ===== CHANGE ROLE =====
  router.post('/staff/:id/role', requireAuth, async (req, res) => {
    if (!hasPermission(req.session.user.role, 'Set Roles')) {
      return res.redirect(`/staff/${req.params.id}?error=Permission denied.`);
    }
    const { new_role } = req.body;
    const validRole = ROLES.find(r => r.name === new_role);
    if (!validRole) return res.redirect(`/staff/${req.params.id}?error=Invalid role.`);

    // Can't set someone to same or higher level than yourself
    const targetLevel = getRoleLevel(new_role);
    const myLevel = getRoleLevel(req.session.user.role);
    if (targetLevel >= myLevel) {
      return res.redirect(`/staff/${req.params.id}?error=Cannot assign a role at or above your own level.`);
    }

    try {
      const oldRole = await pool.query('SELECT role, username FROM users WHERE id = $1', [req.params.id]);
      await pool.query('UPDATE users SET role = $1 WHERE id = $2', [new_role, req.params.id]);

      // Notify user
      await pool.query(
        'INSERT INTO notifications (user_id, type, title, message, link) VALUES ($1, $2, $3, $4, $5)',
        [req.params.id, 'role_change', 'Role Changed',
         `Your role has been changed from ${oldRole.rows[0].role} to ${new_role} by ${req.session.user.username}.`,
         `/staff/${req.params.id}`]
      );

      // Audit log
      await pool.query(
        'INSERT INTO audit_log (user_id, action, target_type, target_id, details) VALUES ($1, $2, $3, $4, $5)',
        [req.session.user.id, 'role_change', 'user', req.params.id,
         JSON.stringify({ old_role: oldRole.rows[0].role, new_role, username: oldRole.rows[0].username })]
      );

      res.redirect(`/staff/${req.params.id}?success=Role changed to ${new_role}.`);
    } catch (err) {
      console.error('Role change error:', err);
      res.redirect(`/staff/${req.params.id}?error=Failed to change role.`);
    }
  });

  // ===== STAFF SEARCH API =====
  router.get('/api/staff/search', requireAuth, async (req, res) => {
    const q = (req.query.q || '').trim().toLowerCase();
    const userLevel = getRoleLevel(req.session.user.role);
    try {
      const result = await pool.query(
        `SELECT id, username, discord_username, role, primary_department, is_online, custom_avatar, avatar_url
         FROM users WHERE status = 'Active' AND role != 'Member'
         AND (LOWER(username) LIKE $1 OR LOWER(role) LIKE $1 OR LOWER(primary_department) LIKE $1 OR LOWER(discord_username) LIKE $1)
         ORDER BY username LIMIT 30`,
        [`%${q}%`]
      );
      const filtered = result.rows.filter(s => userLevel >= getRoleLevel(s.role));
      res.json({ staff: filtered });
    } catch (err) {
      res.status(500).json({ error: 'Search failed' });
    }
  });

  // ===== HIERARCHY =====
  router.get('/hierarchy', requireAuth, requireStaff, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT id, username, role, is_online, custom_avatar, avatar_url FROM users
         WHERE status = 'Active' AND role != 'Member'
         ORDER BY username`
      );
      // Group by role
      const byRole = {};
      result.rows.forEach(u => {
        if (!byRole[u.role]) byRole[u.role] = [];
        byRole[u.role].push(u);
      });

      res.render('pages/hierarchy', {
        title: 'Hierarchy',
        user: req.session.user,
        byRole,
        ROLES: ROLES.filter(r => r.name !== 'Member')
      });
    } catch (err) {
      console.error('Hierarchy error:', err);
      res.status(500).render('pages/error', { title: 'Error', code: 500, message: 'Failed to load hierarchy.', user: req.session.user });
    }
  });

  // ===== PERMISSIONS GRID =====
  router.get('/permissions', requireAuth, requireStaff, async (req, res) => {
    res.render('pages/permissions', {
      title: 'Permissions',
      user: req.session.user,
      ROLES: ROLES.filter(r => r.name !== 'Member'),
      PERMISSIONS
    });
  });

  return router;
};
