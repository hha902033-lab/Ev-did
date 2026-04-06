const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { hasPermission, getRoleLevel } = require('../config/roles');

module.exports = function(pool) {

  // ===== ANNOUNCEMENTS FEED =====
  router.get('/announcements', requireAuth, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT a.*, u.username as author,
          (SELECT COUNT(*) FROM announcement_comments WHERE announcement_id = a.id) as comment_count
         FROM announcements a LEFT JOIN users u ON u.id = a.author_id
         ORDER BY a.is_pinned DESC, a.created_at DESC LIMIT 50`
      );
      const canPost = hasPermission(req.session.user.role, 'Post Announcements');
      const isStaff = getRoleLevel(req.session.user.role) >= 1;

      res.render('pages/announcements', {
        title: 'Announcements',
        user: req.session.user,
        announcements: result.rows,
        canPost,
        isStaff
      });
    } catch (err) {
      console.error('Announcements error:', err);
      res.status(500).render('pages/error', { title: 'Error', code: 500, message: 'Failed to load announcements.', user: req.session.user });
    }
  });

  // ===== CREATE ANNOUNCEMENT =====
  router.get('/announcements/new', requireAuth, async (req, res) => {
    if (!hasPermission(req.session.user.role, 'Post Announcements')) {
      return res.status(403).render('pages/error', { title: 'Forbidden', code: 403, message: 'Permission denied.', user: req.session.user });
    }
    res.render('pages/announcement-new', {
      title: 'New Announcement',
      user: req.session.user,
      breadcrumbs: [{ label: 'Announcements', href: '/announcements' }, { label: 'New' }]
    });
  });

  router.post('/announcements/new', requireAuth, async (req, res) => {
    if (!hasPermission(req.session.user.role, 'Post Announcements')) return res.status(403).send('Forbidden');
    const { title, content, category, is_pinned } = req.body;
    if (!title || !content) return res.redirect('/announcements/new?error=Title and content required');

    try {
      const result = await pool.query(
        'INSERT INTO announcements (title, content, category, is_pinned, author_id) VALUES ($1, $2, $3, $4, $5) RETURNING id',
        [title, content, category || null, is_pinned === 'on', req.session.user.id]
      );
      await pool.query(
        'INSERT INTO audit_log (user_id, action, target_type, target_id, details) VALUES ($1, $2, $3, $4, $5)',
        [req.session.user.id, 'announcement_create', 'announcement', result.rows[0].id, JSON.stringify({ title })]
      );
      res.redirect(`/announcements/${result.rows[0].id}`);
    } catch (err) {
      console.error('Create announcement error:', err);
      res.redirect('/announcements/new?error=Failed');
    }
  });

  // ===== ANNOUNCEMENT DETAIL =====
  router.get('/announcements/:id', requireAuth, async (req, res) => {
    try {
      const result = await pool.query(
        'SELECT a.*, u.username as author, u.role as author_role FROM announcements a LEFT JOIN users u ON u.id = a.author_id WHERE a.id = $1',
        [req.params.id]
      );
      if (result.rows.length === 0) {
        return res.status(404).render('pages/error', { title: 'Not Found', code: 404, message: 'Announcement not found.', user: req.session.user });
      }
      const announcement = result.rows[0];

      const comments = await pool.query(
        'SELECT ac.*, u.username, u.role FROM announcement_comments ac JOIN users u ON u.id = ac.user_id WHERE ac.announcement_id = $1 ORDER BY ac.created_at ASC',
        [req.params.id]
      );

      const isStaff = getRoleLevel(req.session.user.role) >= 1;
      const canPost = hasPermission(req.session.user.role, 'Post Announcements');

      res.render('pages/announcement-detail', {
        title: announcement.title,
        user: req.session.user,
        announcement,
        comments: comments.rows,
        isStaff,
        canPost,
        breadcrumbs: [{ label: 'Announcements', href: '/announcements' }, { label: announcement.title }],
        success: req.query.success || null
      });
    } catch (err) {
      console.error('Announcement detail error:', err);
      res.status(500).render('pages/error', { title: 'Error', code: 500, message: 'Failed to load announcement.', user: req.session.user });
    }
  });

  // ===== COMMENT =====
  router.post('/announcements/:id/comment', requireAuth, async (req, res) => {
    // Staff can comment, members cannot
    if (getRoleLevel(req.session.user.role) < 1) {
      return res.redirect(`/announcements/${req.params.id}`);
    }
    const { content } = req.body;
    if (!content || !content.trim()) return res.redirect(`/announcements/${req.params.id}`);
    try {
      await pool.query(
        'INSERT INTO announcement_comments (announcement_id, user_id, content) VALUES ($1, $2, $3)',
        [req.params.id, req.session.user.id, content.trim()]
      );
      res.redirect(`/announcements/${req.params.id}?success=Comment added.`);
    } catch (err) {
      res.redirect(`/announcements/${req.params.id}`);
    }
  });

  // ===== DELETE ANNOUNCEMENT =====
  router.post('/announcements/:id/delete', requireAuth, async (req, res) => {
    if (!hasPermission(req.session.user.role, 'Post Announcements')) return res.status(403).send('Forbidden');
    try {
      await pool.query('DELETE FROM announcements WHERE id = $1', [req.params.id]);
      res.redirect('/announcements');
    } catch (err) {
      res.redirect(`/announcements/${req.params.id}`);
    }
  });

  // ===== TOGGLE PIN =====
  router.post('/announcements/:id/pin', requireAuth, async (req, res) => {
    if (!hasPermission(req.session.user.role, 'Post Announcements')) return res.status(403).send('Forbidden');
    try {
      await pool.query('UPDATE announcements SET is_pinned = NOT is_pinned WHERE id = $1', [req.params.id]);
      res.redirect(`/announcements/${req.params.id}`);
    } catch (err) {
      res.redirect(`/announcements/${req.params.id}`);
    }
  });

  return router;
};
