const express = require('express');
const router = express.Router();
const { requireAuth, requireStaff } = require('../middleware/auth');
const { getRoleLevel, hasPermission } = require('../config/roles');

module.exports = function(pool, io) {

  // ===== CHAT PAGE =====
  router.get('/chat', requireAuth, requireStaff, async (req, res) => {
    const userLevel = getRoleLevel(req.session.user.role);
    try {
      const rooms = await pool.query('SELECT * FROM chat_rooms ORDER BY is_default DESC, name');
      const visibleRooms = rooms.rows.filter(r => userLevel >= getRoleLevel(r.min_role));

      res.render('pages/chat', {
        title: 'Staff Chat',
        user: req.session.user,
        rooms: visibleRooms,
        canCreateRoom: hasPermission(req.session.user.role, 'Create Rooms'),
        isAdmin: getRoleLevel(req.session.user.role) >= 7
      });
    } catch (err) {
      console.error('Chat error:', err);
      res.status(500).render('pages/error', { title: 'Error', code: 500, message: 'Failed to load chat.', user: req.session.user });
    }
  });

  // ===== ROOM MESSAGES API =====
  router.get('/api/chat/rooms/:roomId/messages', requireAuth, async (req, res) => {
    const before = req.query.before; // message ID for infinite scroll
    const limit = 40;
    try {
      // Check access
      const room = await pool.query('SELECT * FROM chat_rooms WHERE id = $1', [req.params.roomId]);
      if (room.rows.length === 0) return res.status(404).json({ error: 'Room not found' });
      if (getRoleLevel(req.session.user.role) < getRoleLevel(room.rows[0].min_role)) {
        return res.status(403).json({ error: 'Access denied' });
      }

      let query, params;
      if (before) {
        query = `SELECT cm.*, u.username, u.role, u.custom_avatar, u.avatar_url,
                   rm.username as reply_to_user, rm_msg.content as reply_to_content
                 FROM chat_messages cm
                 JOIN users u ON u.id = cm.user_id
                 LEFT JOIN chat_messages rm_msg ON rm_msg.id = cm.reply_to
                 LEFT JOIN users rm ON rm.id = rm_msg.user_id
                 WHERE cm.room_id = $1 AND cm.id < $2
                 ORDER BY cm.created_at DESC LIMIT $3`;
        params = [req.params.roomId, before, limit];
      } else {
        query = `SELECT cm.*, u.username, u.role, u.custom_avatar, u.avatar_url,
                   rm.username as reply_to_user, rm_msg.content as reply_to_content
                 FROM chat_messages cm
                 JOIN users u ON u.id = cm.user_id
                 LEFT JOIN chat_messages rm_msg ON rm_msg.id = cm.reply_to
                 LEFT JOIN users rm ON rm.id = rm_msg.user_id
                 WHERE cm.room_id = $1
                 ORDER BY cm.created_at DESC LIMIT $2`;
        params = [req.params.roomId, limit];
      }

      const result = await pool.query(query, params);

      // Get reactions for these messages
      const msgIds = result.rows.map(m => m.id);
      let reactions = [];
      if (msgIds.length > 0) {
        const rResult = await pool.query(
          `SELECT cr.*, u.username FROM chat_reactions cr
           JOIN users u ON u.id = cr.user_id
           WHERE cr.message_id = ANY($1)`,
          [msgIds]
        );
        reactions = rResult.rows;
      }

      // Update read receipt
      if (result.rows.length > 0) {
        const latestId = result.rows[0].id;
        await pool.query(
          `INSERT INTO chat_read_receipts (user_id, room_id, last_read_message_id, updated_at)
           VALUES ($1, $2, $3, NOW())
           ON CONFLICT (user_id, room_id) DO UPDATE SET last_read_message_id = GREATEST(chat_read_receipts.last_read_message_id, $3), updated_at = NOW()`,
          [req.session.user.id, req.params.roomId, latestId]
        );
      }

      res.json({
        messages: result.rows.reverse(), // chronological
        reactions,
        hasMore: result.rows.length === limit
      });
    } catch (err) {
      console.error('Messages error:', err);
      res.status(500).json({ error: 'Failed to load messages' });
    }
  });

  // ===== PIN/UNPIN =====
  router.post('/api/chat/messages/:id/pin', requireAuth, async (req, res) => {
    if (getRoleLevel(req.session.user.role) < 7) return res.status(403).json({ error: 'Admin only' });
    try {
      const msg = await pool.query('SELECT is_pinned, room_id FROM chat_messages WHERE id = $1', [req.params.id]);
      if (msg.rows.length === 0) return res.status(404).json({ error: 'Not found' });
      const newPin = !msg.rows[0].is_pinned;
      await pool.query('UPDATE chat_messages SET is_pinned = $1 WHERE id = $2', [newPin, req.params.id]);
      io.to(`room-${msg.rows[0].room_id}`).emit('message-pinned', { id: parseInt(req.params.id), is_pinned: newPin });
      res.json({ ok: true, is_pinned: newPin });
    } catch (err) {
      res.status(500).json({ error: 'Failed' });
    }
  });

  // ===== REACT =====
  router.post('/api/chat/messages/:id/react', requireAuth, async (req, res) => {
    const { emoji } = req.body;
    if (!emoji) return res.status(400).json({ error: 'Emoji required' });
    try {
      const msg = await pool.query('SELECT room_id FROM chat_messages WHERE id = $1', [req.params.id]);
      if (msg.rows.length === 0) return res.status(404).json({ error: 'Not found' });
      // Toggle reaction
      const existing = await pool.query(
        'SELECT id FROM chat_reactions WHERE message_id = $1 AND user_id = $2 AND emoji = $3',
        [req.params.id, req.session.user.id, emoji]
      );
      if (existing.rows.length > 0) {
        await pool.query('DELETE FROM chat_reactions WHERE id = $1', [existing.rows[0].id]);
      } else {
        await pool.query(
          'INSERT INTO chat_reactions (message_id, user_id, emoji) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
          [req.params.id, req.session.user.id, emoji]
        );
      }
      // Get updated reactions
      const reactions = await pool.query(
        'SELECT cr.*, u.username FROM chat_reactions cr JOIN users u ON u.id = cr.user_id WHERE cr.message_id = $1',
        [req.params.id]
      );
      io.to(`room-${msg.rows[0].room_id}`).emit('reactions-updated', { message_id: parseInt(req.params.id), reactions: reactions.rows });
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: 'Failed' });
    }
  });

  // ===== ONLINE USERS =====
  router.get('/api/chat/online', requireAuth, async (req, res) => {
    try {
      const result = await pool.query(
        "SELECT id, username, role, custom_avatar, avatar_url, is_online, last_seen FROM users WHERE is_online = true AND role != 'Member' ORDER BY username"
      );
      res.json({ users: result.rows });
    } catch (err) {
      res.status(500).json({ error: 'Failed' });
    }
  });

  // ===== SOCKET.IO CHAT EVENTS =====
  io.on('connection', (socket) => {
    const session = socket.request.session;
    if (!session || !session.user) return;
    const user = session.user;

    // Join room
    socket.on('join-room', async (roomId) => {
      // Verify access
      try {
        const room = await pool.query('SELECT min_role FROM chat_rooms WHERE id = $1', [roomId]);
        if (room.rows.length === 0) return;
        if (getRoleLevel(user.role) < getRoleLevel(room.rows[0].min_role)) return;
        socket.join(`room-${roomId}`);
        socket.currentRoom = roomId;
      } catch (err) { /* ignore */ }
    });

    // Leave room
    socket.on('leave-room', (roomId) => {
      socket.leave(`room-${roomId}`);
      if (socket.currentRoom === roomId) socket.currentRoom = null;
    });

    // Send message
    socket.on('send-message', async (data) => {
      const { room_id, content, reply_to } = data;
      if (!content || !content.trim() || !room_id) return;
      try {
        const room = await pool.query('SELECT min_role FROM chat_rooms WHERE id = $1', [room_id]);
        if (room.rows.length === 0) return;
        if (getRoleLevel(user.role) < getRoleLevel(room.rows[0].min_role)) return;

        const result = await pool.query(
          'INSERT INTO chat_messages (room_id, user_id, content, reply_to) VALUES ($1, $2, $3, $4) RETURNING *',
          [room_id, user.id, content.trim(), reply_to || null]
        );
        const msg = result.rows[0];

        // Get reply info if needed
        let reply_to_user = null, reply_to_content = null;
        if (reply_to) {
          const rr = await pool.query(
            'SELECT cm.content, u.username FROM chat_messages cm JOIN users u ON u.id = cm.user_id WHERE cm.id = $1',
            [reply_to]
          );
          if (rr.rows.length > 0) {
            reply_to_user = rr.rows[0].username;
            reply_to_content = rr.rows[0].content;
          }
        }

        io.to(`room-${room_id}`).emit('new-message', {
          ...msg,
          username: user.username,
          role: user.role,
          custom_avatar: user.avatar_url,
          avatar_url: user.avatar_url,
          reply_to_user,
          reply_to_content
        });
      } catch (err) {
        console.error('Send message error:', err);
      }
    });

    // Typing indicator
    socket.on('typing', (roomId) => {
      socket.to(`room-${roomId}`).emit('user-typing', { username: user.username, room_id: roomId });
    });

    socket.on('stop-typing', (roomId) => {
      socket.to(`room-${roomId}`).emit('user-stop-typing', { username: user.username, room_id: roomId });
    });
  });

  return router;
};
