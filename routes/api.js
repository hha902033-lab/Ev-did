const express = require('express');
const router = express.Router();
const { requireApiKey } = require('../middleware/auth');

module.exports = function(pool, io) {

  // Mod action from bot
  router.post('/api/bot/mod-action', requireApiKey(pool), async (req, res) => {
    const { target_discord_id, target_username, action_type, reason, moderator, moderator_discord_id, source } = req.body;
    try {
      const noReason = !reason || reason.trim() === '' || reason.toLowerCase() === 'no reason provided';
      const result = await pool.query(
        `INSERT INTO mod_actions (target_discord_id, target_username, action_type, reason, moderator, moderator_discord_id, source, no_reason_alert)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [target_discord_id, target_username, action_type, reason || null, moderator, moderator_discord_id, source || 'bot', noReason]
      );

      // If no reason, create admin alert
      if (noReason) {
        await pool.query(
          'INSERT INTO admin_alerts (alert_type, message, related_id) VALUES ($1, $2, $3)',
          ['missing_reason', `Mod action #${result.rows[0].id} (${action_type} on ${target_username}) has no reason.`, result.rows[0].id]
        );
      }

      // Emit real-time update
      if (io) {
        io.emit('new-mod-action', {
          id: result.rows[0].id,
          target_username, action_type, reason, moderator, source: source || 'bot',
          created_at: new Date().toISOString()
        });
      }

      res.json({ ok: true, id: result.rows[0].id });
    } catch (err) {
      console.error('Bot mod-action error:', err);
      res.status(500).json({ error: 'Failed to log mod action' });
    }
  });

  // General event from bot
  router.post('/api/bot/event', requireApiKey(pool), async (req, res) => {
    const { event_type, data } = req.body;
    try {
      switch (event_type) {
        case 'message': {
          await pool.query(
            `INSERT INTO discord_messages (message_id, channel_id, channel_name, author_id, author_username, content)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [data.message_id, data.channel_id, data.channel_name, data.author_id, data.author_username, data.content]
          );
          // Update message stats
          await pool.query(
            `INSERT INTO discord_message_stats (author_id, channel_id, message_date, message_count)
             VALUES ($1, $2, CURRENT_DATE, 1)
             ON CONFLICT (author_id, channel_id, message_date) DO UPDATE SET message_count = discord_message_stats.message_count + 1`,
            [data.author_id, data.channel_id]
          );
          // Update member last message
          await pool.query(
            `UPDATE discord_members SET last_message_at = NOW(), total_messages = total_messages + 1, updated_at = NOW()
             WHERE discord_id = $1`,
            [data.author_id]
          );
          break;
        }
        case 'member_join': {
          await pool.query(
            `INSERT INTO discord_members (discord_id, username, display_name, avatar_url, roles, joined_at)
             VALUES ($1, $2, $3, $4, $5, NOW())
             ON CONFLICT (discord_id) DO UPDATE SET username = $2, display_name = $3, avatar_url = $4, roles = $5, is_in_server = true, joined_at = NOW(), updated_at = NOW()`,
            [data.discord_id, data.username, data.display_name, data.avatar_url, JSON.stringify(data.roles || [])]
          );
          await pool.query(
            'INSERT INTO discord_member_history (discord_id, event_type) VALUES ($1, $2)',
            [data.discord_id, 'join']
          );
          await pool.query(
            'INSERT INTO discord_audit_events (event_type, target_id, target_username, details) VALUES ($1, $2, $3, $4)',
            ['member_join', data.discord_id, data.username, JSON.stringify(data)]
          );
          break;
        }
        case 'member_leave': {
          await pool.query(
            'UPDATE discord_members SET is_in_server = false, updated_at = NOW() WHERE discord_id = $1',
            [data.discord_id]
          );
          await pool.query(
            'INSERT INTO discord_member_history (discord_id, event_type, reason) VALUES ($1, $2, $3)',
            [data.discord_id, 'leave', data.reason || 'left']
          );
          await pool.query(
            'INSERT INTO discord_audit_events (event_type, target_id, target_username, details) VALUES ($1, $2, $3, $4)',
            ['member_leave', data.discord_id, data.username, JSON.stringify(data)]
          );
          break;
        }
        case 'member_ban': {
          await pool.query(
            'UPDATE discord_members SET is_in_server = false, updated_at = NOW() WHERE discord_id = $1',
            [data.discord_id]
          );
          await pool.query(
            'INSERT INTO discord_member_history (discord_id, event_type, reason) VALUES ($1, $2, $3)',
            [data.discord_id, 'ban', data.reason || 'banned']
          );
          await pool.query(
            'INSERT INTO discord_audit_events (event_type, target_id, target_username, executor_id, executor_username, details) VALUES ($1, $2, $3, $4, $5, $6)',
            ['member_ban', data.discord_id, data.username, data.executor_id, data.executor_username, JSON.stringify(data)]
          );
          break;
        }
        case 'member_unban': {
          await pool.query(
            'INSERT INTO discord_member_history (discord_id, event_type) VALUES ($1, $2)',
            [data.discord_id, 'unban']
          );
          await pool.query(
            'INSERT INTO discord_audit_events (event_type, target_id, target_username, executor_id, executor_username, details) VALUES ($1, $2, $3, $4, $5, $6)',
            ['member_unban', data.discord_id, data.username, data.executor_id, data.executor_username, JSON.stringify(data)]
          );
          break;
        }
        case 'role_change': {
          await pool.query(
            `UPDATE discord_members SET roles = $1, updated_at = NOW() WHERE discord_id = $2`,
            [JSON.stringify(data.roles || []), data.discord_id]
          );
          await pool.query(
            'INSERT INTO discord_audit_events (event_type, target_id, target_username, details) VALUES ($1, $2, $3, $4)',
            ['role_change', data.discord_id, data.username, JSON.stringify(data)]
          );
          break;
        }
        case 'message_delete':
        case 'message_bulk_delete':
        case 'channel_create':
        case 'channel_delete':
        case 'channel_edit':
        case 'member_update': {
          await pool.query(
            'INSERT INTO discord_audit_events (event_type, target_id, target_username, executor_id, executor_username, details) VALUES ($1, $2, $3, $4, $5, $6)',
            [event_type, data.target_id || null, data.target_username || null, data.executor_id || null, data.executor_username || null, JSON.stringify(data)]
          );
          break;
        }
        case 'bot_status': {
          if (data.status === 'disconnected') {
            await pool.query(
              'INSERT INTO admin_alerts (alert_type, message) VALUES ($1, $2)',
              ['bot_disconnect', 'Discord bot has disconnected! Events may be missed until it reconnects.']
            );
          }
          break;
        }
        default:
          await pool.query(
            'INSERT INTO discord_audit_events (event_type, details) VALUES ($1, $2)',
            [event_type, JSON.stringify(data)]
          );
      }

      if (io) {
        io.emit('bot-event', { event_type, data });
      }

      res.json({ ok: true });
    } catch (err) {
      console.error('Bot event error:', err);
      res.status(500).json({ error: 'Failed to process event' });
    }
  });

  // ===== BOT POLLING: Pending LOA role changes =====
  router.get('/api/bot/pending-loa', requireApiKey(pool), async (req, res) => {
    try {
      // LOAs approved and currently active — need "On Leave" role added
      const toAdd = await pool.query(
        `SELECT lr.id, u.discord_id, u.username FROM loa_requests lr
         JOIN users u ON u.id = lr.user_id
         WHERE lr.status = 'Approved' AND lr.start_date <= CURRENT_DATE AND lr.end_date >= CURRENT_DATE
         AND u.discord_id IS NOT NULL`
      );

      // LOAs that have expired — need "On Leave" role removed
      const toRemove = await pool.query(
        `SELECT lr.id, u.discord_id, u.username FROM loa_requests lr
         JOIN users u ON u.id = lr.user_id
         WHERE lr.status = 'Approved' AND lr.end_date < CURRENT_DATE AND lr.reminder_sent = false
         AND u.discord_id IS NOT NULL`
      );

      // Mark expired LOAs as reminded
      if (toRemove.rows.length > 0) {
        const ids = toRemove.rows.map(r => r.id);
        await pool.query('UPDATE loa_requests SET reminder_sent = true WHERE id = ANY($1)', [ids]);
      }

      res.json({ to_add: toAdd.rows, to_remove: toRemove.rows });
    } catch (err) {
      res.status(500).json({ error: 'Failed' });
    }
  });

  // ===== BOT POLLING: Pending DM notifications =====
  router.get('/api/bot/pending-notifications', requireApiKey(pool), async (req, res) => {
    try {
      // Get unread notifications for users with discord_ids that are type role_change or strike
      const result = await pool.query(
        `SELECT n.id, n.title, n.message, u.discord_id FROM notifications n
         JOIN users u ON u.id = n.user_id
         WHERE n.is_read = false AND n.type IN ('role_change', 'strike')
         AND u.discord_id IS NOT NULL
         ORDER BY n.created_at DESC LIMIT 10`
      );

      // Mark them as sent (we use is_read since there's no separate dm_sent column)
      if (result.rows.length > 0) {
        const ids = result.rows.map(r => r.id);
        await pool.query('UPDATE notifications SET is_read = true WHERE id = ANY($1)', [ids]);
      }

      res.json({ notifications: result.rows });
    } catch (err) {
      res.status(500).json({ error: 'Failed' });
    }
  });

  return router;
};
