const express = require('express');
const router = express.Router();
const { requireAuth, requireStaff } = require('../middleware/auth');
const { getRoleLevel, isAdmin, ROLES } = require('../config/roles');

// Daily tasks per role
const DAILY_TASKS = {
  'Trial Staff': [
    { key: 'check_announcements', label: 'Check announcements' },
    { key: 'observe_chat', label: 'Observe & learn in chat' },
    { key: 'practice_commands', label: 'Practice commands' },
    { key: 'stay_active', label: 'Stay active in the community' }
  ],
  'Staff Intern': [
    { key: 'check_announcements', label: 'Check announcements' },
    { key: 'monitor_chat', label: 'Monitor chat' },
    { key: 'assist_moderation', label: 'Assist with moderation' },
    { key: 'handle_tickets', label: 'Handle simple tickets' },
    { key: 'welcome_members', label: 'Welcome new members' },
    { key: 'watch_minors', label: 'Watch for minor safety issues' }
  ],
  'Junior Staff': [
    { key: 'check_announcements', label: 'Check announcements' },
    { key: 'monitor_chat', label: 'Monitor chat actively' },
    { key: 'enforce_rules', label: 'Enforce rules' },
    { key: 'respond_issues', label: 'Respond to issues' },
    { key: 'welcome_members', label: 'Welcome new members' },
    { key: 'handle_tickets', label: 'Handle tickets' },
    { key: 'log_important', label: 'Log important things' },
    { key: 'maintain_inclusivity', label: 'Maintain inclusivity' }
  ],
  'Senior Staff': [
    { key: 'check_announcements', label: 'Check announcements' },
    { key: 'advanced_moderation', label: 'Advanced moderation' },
    { key: 'assist_escalated', label: 'Assist with escalated issues' },
    { key: 'support_junior', label: 'Support Junior Staff' },
    { key: 'maintain_order', label: 'Maintain order' },
    { key: 'handle_tickets', label: 'Handle tickets' },
    { key: 'lead_example', label: 'Lead by example' }
  ],
  'Lead Staff': [
    { key: 'check_announcements', label: 'Check announcements' },
    { key: 'oversee_staff', label: 'Oversee Junior/Senior Staff' },
    { key: 'manage_moderation', label: 'Manage moderation flow' },
    { key: 'activity_checks', label: 'Activity checks' },
    { key: 'staff_guidance', label: 'Provide staff guidance' },
    { key: 'escalation_point', label: 'Be escalation point' },
    { key: 'review_tickets', label: 'Review tickets' }
  ]
};

// Admin tasks (for level 6+)
const ADMIN_TASKS = [
  { key: 'check_announcements', label: 'Check announcements' },
  { key: 'review_mod_logs', label: 'Review moderation logs' },
  { key: 'check_pending', label: 'Check pending users & LOAs' },
  { key: 'ensure_policy', label: 'Ensure policy compliance' },
  { key: 'oversee_staff', label: 'Oversee staff operations' },
  { key: 'manage_moderation', label: 'Manage moderation flow' },
  { key: 'activity_checks', label: 'Activity checks' },
  { key: 'review_tickets', label: 'Review tickets' }
];

// CM+ tasks
const CM_TASKS = [
  { key: 'check_all_channels', label: 'Check all channels' },
  { key: 'oversee_teams', label: 'Oversee all teams' },
  { key: 'enforce_policy', label: 'Enforce policy' },
  { key: 'coordinate_events', label: 'Coordinate events' },
  { key: 'handle_escalated', label: 'Handle escalated moderation' },
  { key: 'review_performance', label: 'Review staff performance' },
  { key: 'manage_operations', label: 'Manage operations' }
];

// CD/Host tasks
const CD_TASKS = [
  { key: 'oversee_community', label: 'Oversee entire community' },
  { key: 'set_vision', label: 'Set vision and direction' },
  { key: 'approve_decisions', label: 'Approve major decisions' },
  { key: 'resolve_conflicts', label: 'Resolve escalated conflicts' },
  { key: 'manage_leadership', label: 'Manage leadership team' },
  { key: 'review_standards', label: 'Review community standards' }
];

function getTasksForRole(role) {
  const level = getRoleLevel(role);
  if (level >= 12) return CD_TASKS;
  if (level >= 11) return CM_TASKS;
  if (level >= 6) return ADMIN_TASKS;
  return DAILY_TASKS[role] || DAILY_TASKS['Trial Staff'];
}

module.exports = function(pool) {

  router.get('/dashboard', requireAuth, async (req, res) => {
    const user = req.session.user;
    const level = getRoleLevel(user.role);

    try {
      // Get time-based greeting
      const hour = new Date().getHours();
      let greeting = 'Good evening';
      if (hour < 12) greeting = 'Good morning';
      else if (hour < 18) greeting = 'Good afternoon';

      // Stats
      const staffCount = await pool.query("SELECT COUNT(*) FROM users WHERE status = 'Active' AND role != 'Member'");
      const pendingLoa = await pool.query("SELECT COUNT(*) FROM loa_requests WHERE status = 'Pending'");
      const todayActions = await pool.query("SELECT COUNT(*) FROM mod_actions WHERE created_at::date = CURRENT_DATE");
      const onlineStaff = await pool.query("SELECT COUNT(*) FROM users WHERE is_online = true AND role != 'Member'");

      // Daily tasks
      const tasks = getTasksForRole(user.role);
      const today = new Date().toISOString().split('T')[0];
      const completedResult = await pool.query(
        'SELECT task_key FROM daily_task_completions WHERE user_id = $1 AND completed_date = $2',
        [user.id, today]
      );
      const completedTasks = completedResult.rows.map(r => r.task_key);

      // Recent announcements
      const announcements = await pool.query(
        'SELECT a.*, u.username as author FROM announcements a LEFT JOIN users u ON a.author_id = u.id ORDER BY a.is_pinned DESC, a.created_at DESC LIMIT 3'
      );

      // Admin alerts (admin only)
      let alerts = [];
      if (isAdmin(user.role)) {
        const alertResult = await pool.query(
          'SELECT * FROM admin_alerts WHERE is_read = false ORDER BY created_at DESC LIMIT 10'
        );
        alerts = alertResult.rows;
      }

      // Pending users count
      const pendingUsers = await pool.query("SELECT COUNT(*) FROM users WHERE status = 'Pending'");

      res.render('pages/dashboard', {
        title: 'Dashboard',
        user,
        greeting,
        stats: {
          staffCount: staffCount.rows[0].count,
          pendingLoa: pendingLoa.rows[0].count,
          todayActions: todayActions.rows[0].count,
          onlineStaff: onlineStaff.rows[0].count,
          pendingUsers: pendingUsers.rows[0].count
        },
        tasks,
        completedTasks,
        announcements: announcements.rows,
        alerts,
        isAdmin: isAdmin(user.role)
      });
    } catch (err) {
      console.error('Dashboard error:', err);
      res.render('pages/error', { title: 'Error', code: 500, message: 'Failed to load dashboard.', user });
    }
  });

  // Task toggle API
  router.post('/api/tasks/toggle', requireAuth, async (req, res) => {
    const { task_key, completed } = req.body;
    const today = new Date().toISOString().split('T')[0];
    try {
      if (completed) {
        await pool.query(
          'INSERT INTO daily_task_completions (user_id, task_key, completed_date) VALUES ($1, $2, $3) ON CONFLICT (user_id, task_key, completed_date) DO NOTHING',
          [req.session.user.id, task_key, today]
        );
      } else {
        await pool.query(
          'DELETE FROM daily_task_completions WHERE user_id = $1 AND task_key = $2 AND completed_date = $3',
          [req.session.user.id, task_key, today]
        );
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: 'Failed to update task' });
    }
  });

  // Dismiss admin alert
  router.post('/api/alerts/dismiss', requireAuth, async (req, res) => {
    if (!isAdmin(req.session.user.role)) return res.status(403).json({ error: 'Forbidden' });
    try {
      await pool.query('UPDATE admin_alerts SET is_read = true WHERE id = $1', [req.body.alert_id]);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: 'Failed to dismiss alert' });
    }
  });

  return router;
};
