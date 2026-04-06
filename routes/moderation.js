const express = require('express');
const router = express.Router();
const { requireAuth, requireStaff } = require('../middleware/auth');
const { hasPermission } = require('../config/roles');

module.exports = function(pool) {

  // ===== MOD ACTION LOG =====
  router.get('/moderation', requireAuth, requireStaff, async (req, res) => {
    const q = req.query.q || '';
    const page = parseInt(req.query.page) || 1;
    const limit = 30;
    const offset = (page - 1) * limit;

    try {
      let where = '';
      let params = [];
      if (q.trim()) {
        where = `WHERE target_discord_id = $1 OR LOWER(target_username) LIKE $2 OR LOWER(moderator) LIKE $2`;
        params = [q.trim(), `%${q.trim().toLowerCase()}%`];
      }

      const countResult = await pool.query(`SELECT COUNT(*) FROM mod_actions ${where}`, params);
      const total = parseInt(countResult.rows[0].count);

      const result = await pool.query(
        `SELECT * FROM mod_actions ${where} ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      );

      res.render('pages/moderation', {
        title: 'Moderation',
        user: req.session.user,
        actions: result.rows,
        query: q,
        page,
        totalPages: Math.ceil(total / limit),
        total
      });
    } catch (err) {
      console.error('Moderation error:', err);
      res.status(500).render('pages/error', { title: 'Error', code: 500, message: 'Failed to load moderation log.', user: req.session.user });
    }
  });

  // ===== EXPORT =====
  router.get('/moderation/export/:format', requireAuth, requireStaff, async (req, res) => {
    try {
      const result = await pool.query('SELECT * FROM mod_actions ORDER BY created_at DESC');
      const actions = result.rows;

      if (req.params.format === 'json') {
        res.setHeader('Content-Disposition', 'attachment; filename=mod-actions.json');
        res.json(actions);
      } else if (req.params.format === 'csv') {
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename=mod-actions.csv');
        const headers = 'ID,Type,Target ID,Target Username,Reason,Moderator,Source,Created At\n';
        const rows = actions.map(a =>
          `${a.id},"${a.action_type}","${a.target_discord_id || ''}","${(a.target_username || '').replace(/"/g, '""')}","${(a.reason || '').replace(/"/g, '""')}","${(a.moderator || '').replace(/"/g, '""')}","${a.source}","${a.created_at}"`
        ).join('\n');
        res.send(headers + rows);
      } else {
        res.status(400).send('Unsupported format');
      }
    } catch (err) {
      res.status(500).send('Export failed');
    }
  });

  // ===== ACTION DETAIL =====
  router.get('/moderation/action/:id', requireAuth, requireStaff, async (req, res) => {
    try {
      const result = await pool.query('SELECT * FROM mod_actions WHERE id = $1', [req.params.id]);
      if (result.rows.length === 0) {
        return res.status(404).render('pages/error', { title: 'Not Found', code: 404, message: 'Mod action not found.', user: req.session.user });
      }
      const action = result.rows[0];

      // Linked case
      let linkedCase = null;
      if (action.case_id) {
        const caseResult = await pool.query('SELECT id, title, status FROM cases WHERE id = $1', [action.case_id]);
        if (caseResult.rows.length > 0) linkedCase = caseResult.rows[0];
      }

      // Available cases for linking
      const openCases = await pool.query("SELECT id, title FROM cases WHERE status != 'Closed' ORDER BY id DESC LIMIT 20");

      res.render('pages/moderation-detail', {
        title: `Action #${action.id}`,
        user: req.session.user,
        action,
        linkedCase,
        openCases: openCases.rows,
        breadcrumbs: [
          { label: 'Moderation', href: '/moderation' },
          { label: `Action #${action.id}` }
        ],
        success: req.query.success || null,
        error: req.query.error || null
      });
    } catch (err) {
      console.error('Action detail error:', err);
      res.status(500).render('pages/error', { title: 'Error', code: 500, message: 'Failed to load action.', user: req.session.user });
    }
  });

  // ===== UPDATE ACTION (notes, evidence, case link) =====
  router.post('/moderation/action/:id', requireAuth, requireStaff, async (req, res) => {
    const { notes, evidence_url, case_id } = req.body;
    try {
      if (notes !== undefined) {
        await pool.query('UPDATE mod_actions SET notes = $1 WHERE id = $2', [notes, req.params.id]);
      }
      if (evidence_url && evidence_url.trim()) {
        await pool.query(
          'UPDATE mod_actions SET evidence_urls = array_append(COALESCE(evidence_urls, ARRAY[]::text[]), $1) WHERE id = $2',
          [evidence_url.trim(), req.params.id]
        );
      }
      if (case_id) {
        await pool.query('UPDATE mod_actions SET case_id = $1 WHERE id = $2', [parseInt(case_id), req.params.id]);
      }
      await pool.query(
        'INSERT INTO audit_log (user_id, action, target_type, target_id) VALUES ($1, $2, $3, $4)',
        [req.session.user.id, 'mod_action_update', 'mod_action', req.params.id]
      );
      res.redirect(`/moderation/action/${req.params.id}?success=Updated.`);
    } catch (err) {
      res.redirect(`/moderation/action/${req.params.id}?error=Failed to update.`);
    }
  });

  // ===== USER MOD PROFILE =====
  router.get('/moderation/user/:discordId', requireAuth, requireStaff, async (req, res) => {
    const discordId = req.params.discordId;
    try {
      // Discord member info
      const memberResult = await pool.query('SELECT * FROM discord_members WHERE discord_id = $1', [discordId]);
      const member = memberResult.rows[0] || null;

      // All mod actions on this user
      const actionsResult = await pool.query(
        'SELECT * FROM mod_actions WHERE target_discord_id = $1 ORDER BY created_at DESC',
        [discordId]
      );

      // Stats
      const stats = { total: 0, warn: 0, mute: 0, kick: 0, ban: 0, unban: 0, other: 0 };
      actionsResult.rows.forEach(a => {
        stats.total++;
        const t = a.action_type.toLowerCase();
        if (t.includes('warn')) stats.warn++;
        else if (t === 'mute' || t === 'timeout') stats.mute++;
        else if (t === 'kick') stats.kick++;
        else if (t === 'ban' || t === 'softban') stats.ban++;
        else if (t === 'unban') stats.unban++;
        else stats.other++;
      });

      // Join/leave history
      const historyResult = await pool.query(
        'SELECT * FROM discord_member_history WHERE discord_id = $1 ORDER BY created_at DESC LIMIT 20',
        [discordId]
      );

      // Message activity (last 30 days)
      const messageStats = await pool.query(
        `SELECT message_date, SUM(message_count) as count
         FROM discord_message_stats WHERE author_id = $1
         AND message_date >= CURRENT_DATE - INTERVAL '30 days'
         GROUP BY message_date ORDER BY message_date DESC`,
        [discordId]
      );

      // Also check if there's a site user with this discord_id
      const siteUser = await pool.query('SELECT id, username, role FROM users WHERE discord_id = $1', [discordId]);

      res.render('pages/moderation-user', {
        title: member ? member.username : `User ${discordId}`,
        user: req.session.user,
        member,
        siteUser: siteUser.rows[0] || null,
        actions: actionsResult.rows,
        stats,
        history: historyResult.rows,
        messageStats: messageStats.rows,
        discordId,
        breadcrumbs: [
          { label: 'Moderation', href: '/moderation' },
          { label: member ? member.username : discordId }
        ]
      });
    } catch (err) {
      console.error('User mod profile error:', err);
      res.status(500).render('pages/error', { title: 'Error', code: 500, message: 'Failed to load user profile.', user: req.session.user });
    }
  });

  return router;
};
