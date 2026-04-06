const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { hasPermission, getRoleLevel } = require('../config/roles');

module.exports = function(pool) {

  // ===== HANDBOOK MAIN PAGE =====
  router.get('/handbook', requireAuth, async (req, res) => {
    try {
      const sections = await pool.query(
        `SELECT s.*, 
          (SELECT COUNT(*) FROM handbook_subsections WHERE section_id = s.id) as subsection_count,
          (SELECT COUNT(*) FROM handbook_quizzes WHERE section_id = s.id) as quiz_count
         FROM handbook_sections s ORDER BY s.sort_order, s.section_number`
      );
      const subsections = await pool.query(
        'SELECT * FROM handbook_subsections ORDER BY section_id, sort_order'
      );

      // Group subsections by section
      const subsBySection = {};
      subsections.rows.forEach(sub => {
        if (!subsBySection[sub.section_id]) subsBySection[sub.section_id] = [];
        subsBySection[sub.section_id].push(sub);
      });

      // Quiz completion status for current user
      const quizResults = await pool.query(
        `SELECT qr.quiz_id, hq.section_id FROM quiz_results qr
         JOIN handbook_quizzes hq ON hq.id = qr.quiz_id
         WHERE qr.user_id = $1`,
        [req.session.user.id]
      );
      const completedSections = new Set(quizResults.rows.map(r => r.section_id));

      const canEdit = hasPermission(req.session.user.role, 'Edit Handbook');

      res.render('pages/handbook', {
        title: 'Handbook',
        user: req.session.user,
        sections: sections.rows,
        subsBySection,
        completedSections,
        canEdit
      });
    } catch (err) {
      console.error('Handbook error:', err);
      res.status(500).render('pages/error', {
        title: 'Error', code: 500, message: 'Failed to load handbook.', user: req.session.user
      });
    }
  });

  // ===== HANDBOOK SECTION DETAIL =====
  router.get('/handbook/:sectionId', requireAuth, async (req, res) => {
    try {
      const section = await pool.query('SELECT * FROM handbook_sections WHERE id = $1', [req.params.sectionId]);
      if (section.rows.length === 0) {
        return res.status(404).render('pages/error', {
          title: 'Not Found', code: 404, message: 'Handbook section not found.', user: req.session.user
        });
      }

      const subsections = await pool.query(
        'SELECT * FROM handbook_subsections WHERE section_id = $1 ORDER BY sort_order',
        [req.params.sectionId]
      );

      // Get all sections for TOC sidebar
      const allSections = await pool.query('SELECT id, section_number, title, icon FROM handbook_sections ORDER BY sort_order, section_number');

      // Quiz info
      const quiz = await pool.query('SELECT * FROM handbook_quizzes WHERE section_id = $1', [req.params.sectionId]);
      let quizCompleted = false;
      let quizResult = null;
      if (quiz.rows.length > 0) {
        const result = await pool.query(
          'SELECT * FROM quiz_results WHERE quiz_id = $1 AND user_id = $2 ORDER BY completed_at DESC LIMIT 1',
          [quiz.rows[0].id, req.session.user.id]
        );
        if (result.rows.length > 0) {
          quizCompleted = true;
          quizResult = result.rows[0];
        }
      }

      const canEdit = hasPermission(req.session.user.role, 'Edit Handbook');

      res.render('pages/handbook-section', {
        title: section.rows[0].title,
        user: req.session.user,
        section: section.rows[0],
        subsections: subsections.rows,
        allSections: allSections.rows,
        quiz: quiz.rows[0] || null,
        quizCompleted,
        quizResult,
        canEdit,
        breadcrumbs: [
          { label: 'Handbook', href: '/handbook' },
          { label: section.rows[0].title }
        ]
      });
    } catch (err) {
      console.error('Handbook section error:', err);
      res.status(500).render('pages/error', {
        title: 'Error', code: 500, message: 'Failed to load section.', user: req.session.user
      });
    }
  });

  // ===== QUIZ PAGE =====
  router.get('/handbook/:sectionId/quiz', requireAuth, async (req, res) => {
    try {
      const section = await pool.query('SELECT * FROM handbook_sections WHERE id = $1', [req.params.sectionId]);
      if (section.rows.length === 0) {
        return res.status(404).render('pages/error', {
          title: 'Not Found', code: 404, message: 'Section not found.', user: req.session.user
        });
      }

      const quiz = await pool.query('SELECT * FROM handbook_quizzes WHERE section_id = $1', [req.params.sectionId]);
      if (quiz.rows.length === 0) {
        return res.status(404).render('pages/error', {
          title: 'No Quiz', code: 404, message: 'No quiz exists for this section yet.', user: req.session.user
        });
      }

      const questions = await pool.query(
        'SELECT * FROM quiz_questions WHERE quiz_id = $1 ORDER BY sort_order',
        [quiz.rows[0].id]
      );

      // Check if already completed
      const prevResult = await pool.query(
        'SELECT * FROM quiz_results WHERE quiz_id = $1 AND user_id = $2 ORDER BY completed_at DESC LIMIT 1',
        [quiz.rows[0].id, req.session.user.id]
      );

      res.render('pages/handbook-quiz', {
        title: `Quiz: ${section.rows[0].title}`,
        user: req.session.user,
        section: section.rows[0],
        quiz: quiz.rows[0],
        questions: questions.rows,
        prevResult: prevResult.rows[0] || null,
        breadcrumbs: [
          { label: 'Handbook', href: '/handbook' },
          { label: section.rows[0].title, href: `/handbook/${section.rows[0].id}` },
          { label: 'Quiz' }
        ]
      });
    } catch (err) {
      console.error('Quiz error:', err);
      res.status(500).render('pages/error', {
        title: 'Error', code: 500, message: 'Failed to load quiz.', user: req.session.user
      });
    }
  });

  // ===== QUIZ SUBMIT =====
  router.post('/handbook/:sectionId/quiz', requireAuth, async (req, res) => {
    try {
      const quiz = await pool.query('SELECT * FROM handbook_quizzes WHERE section_id = $1', [req.params.sectionId]);
      if (quiz.rows.length === 0) return res.status(404).json({ error: 'Quiz not found' });

      const questions = await pool.query(
        'SELECT * FROM quiz_questions WHERE quiz_id = $1 ORDER BY sort_order',
        [quiz.rows[0].id]
      );

      let score = 0;
      const total = questions.rows.length;
      const answers = {};

      questions.rows.forEach(q => {
        const userAnswer = (req.body[`q_${q.id}`] || '').trim();
        answers[q.id] = userAnswer;

        if (q.question_type === 'short_answer') {
          // Case-insensitive comparison for short answer
          if (userAnswer.toLowerCase() === q.correct_answer.toLowerCase()) score++;
        } else {
          if (userAnswer === q.correct_answer) score++;
        }
      });

      await pool.query(
        'INSERT INTO quiz_results (quiz_id, user_id, score, total, answers) VALUES ($1, $2, $3, $4, $5)',
        [quiz.rows[0].id, req.session.user.id, score, total, JSON.stringify(answers)]
      );

      // Audit log
      await pool.query(
        'INSERT INTO audit_log (user_id, action, target_type, target_id, details) VALUES ($1, $2, $3, $4, $5)',
        [req.session.user.id, 'quiz_completed', 'quiz', quiz.rows[0].id,
         JSON.stringify({ section_id: req.params.sectionId, score, total })]
      );

      res.redirect(`/handbook/${req.params.sectionId}/quiz?completed=true&score=${score}&total=${total}`);
    } catch (err) {
      console.error('Quiz submit error:', err);
      res.status(500).json({ error: 'Failed to submit quiz' });
    }
  });

  // ===== SEARCH API =====
  router.get('/api/handbook/search', requireAuth, async (req, res) => {
    const q = (req.query.q || '').trim();
    if (!q) return res.json({ sections: [], subsections: [] });

    try {
      const sections = await pool.query(
        `SELECT id, section_number, title, icon FROM handbook_sections
         WHERE LOWER(title) LIKE $1 ORDER BY sort_order`,
        [`%${q.toLowerCase()}%`]
      );

      const subsections = await pool.query(
        `SELECT hs.id, hs.section_id, hs.subsection_id, hs.title,
                LEFT(hs.content, 150) as preview,
                s.title as section_title, s.section_number
         FROM handbook_subsections hs
         JOIN handbook_sections s ON s.id = hs.section_id
         WHERE LOWER(hs.title) LIKE $1 OR LOWER(hs.content) LIKE $1
         ORDER BY s.sort_order, hs.sort_order
         LIMIT 20`,
        [`%${q.toLowerCase()}%`]
      );

      res.json({ sections: sections.rows, subsections: subsections.rows });
    } catch (err) {
      res.status(500).json({ error: 'Search failed' });
    }
  });

  // ===== CMS: CREATE SECTION (Head Admin+) =====
  router.post('/api/handbook/sections', requireAuth, async (req, res) => {
    if (!hasPermission(req.session.user.role, 'Edit Handbook')) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { title, icon } = req.body;
    if (!title) return res.status(400).json({ error: 'Title is required' });

    try {
      const maxNum = await pool.query('SELECT COALESCE(MAX(section_number), 0) as max FROM handbook_sections');
      const nextNum = parseInt(maxNum.rows[0].max) + 1;
      const maxOrder = await pool.query('SELECT COALESCE(MAX(sort_order), 0) as max FROM handbook_sections');
      const nextOrder = parseInt(maxOrder.rows[0].max) + 1;

      const result = await pool.query(
        'INSERT INTO handbook_sections (section_number, title, icon, sort_order) VALUES ($1, $2, $3, $4) RETURNING *',
        [nextNum, title, icon || '🌙', nextOrder]
      );

      await pool.query(
        'INSERT INTO audit_log (user_id, action, target_type, target_id, details) VALUES ($1, $2, $3, $4, $5)',
        [req.session.user.id, 'handbook_section_create', 'handbook_section', result.rows[0].id,
         JSON.stringify({ title })]
      );

      res.json({ ok: true, section: result.rows[0] });
    } catch (err) {
      console.error('Create section error:', err);
      res.status(500).json({ error: 'Failed to create section' });
    }
  });

  // ===== CMS: UPDATE SECTION =====
  router.put('/api/handbook/sections/:id', requireAuth, async (req, res) => {
    if (!hasPermission(req.session.user.role, 'Edit Handbook')) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { title, icon, sort_order } = req.body;
    try {
      await pool.query(
        'UPDATE handbook_sections SET title = COALESCE($1, title), icon = COALESCE($2, icon), sort_order = COALESCE($3, sort_order), updated_at = NOW() WHERE id = $4',
        [title, icon, sort_order, req.params.id]
      );
      await pool.query(
        'INSERT INTO audit_log (user_id, action, target_type, target_id, details) VALUES ($1, $2, $3, $4, $5)',
        [req.session.user.id, 'handbook_section_update', 'handbook_section', req.params.id,
         JSON.stringify({ title, icon })]
      );
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: 'Failed to update section' });
    }
  });

  // ===== CMS: DELETE SECTION =====
  router.delete('/api/handbook/sections/:id', requireAuth, async (req, res) => {
    if (!hasPermission(req.session.user.role, 'Edit Handbook')) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    try {
      await pool.query('DELETE FROM handbook_sections WHERE id = $1', [req.params.id]);
      await pool.query(
        'INSERT INTO audit_log (user_id, action, target_type, target_id) VALUES ($1, $2, $3, $4)',
        [req.session.user.id, 'handbook_section_delete', 'handbook_section', req.params.id]
      );
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: 'Failed to delete section' });
    }
  });

  // ===== CMS: CREATE SUBSECTION =====
  router.post('/api/handbook/subsections', requireAuth, async (req, res) => {
    if (!hasPermission(req.session.user.role, 'Edit Handbook')) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { section_id, title, content } = req.body;
    if (!section_id || !title || !content) return res.status(400).json({ error: 'All fields required' });

    try {
      // Generate subsection_id
      const section = await pool.query('SELECT section_number FROM handbook_sections WHERE id = $1', [section_id]);
      if (section.rows.length === 0) return res.status(404).json({ error: 'Section not found' });
      const maxSub = await pool.query(
        'SELECT COALESCE(MAX(sort_order), 0) as max FROM handbook_subsections WHERE section_id = $1',
        [section_id]
      );
      const nextOrder = parseInt(maxSub.rows[0].max) + 1;
      const subId = `${section.rows[0].section_number}.${nextOrder}`;

      const result = await pool.query(
        'INSERT INTO handbook_subsections (section_id, subsection_id, title, content, sort_order) VALUES ($1, $2, $3, $4, $5) RETURNING *',
        [section_id, subId, title, content, nextOrder]
      );

      await pool.query(
        'INSERT INTO audit_log (user_id, action, target_type, target_id, details) VALUES ($1, $2, $3, $4, $5)',
        [req.session.user.id, 'handbook_subsection_create', 'handbook_subsection', result.rows[0].id,
         JSON.stringify({ section_id, title })]
      );

      res.json({ ok: true, subsection: result.rows[0] });
    } catch (err) {
      console.error('Create subsection error:', err);
      res.status(500).json({ error: 'Failed to create subsection' });
    }
  });

  // ===== CMS: UPDATE SUBSECTION =====
  router.put('/api/handbook/subsections/:id', requireAuth, async (req, res) => {
    if (!hasPermission(req.session.user.role, 'Edit Handbook')) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { title, content } = req.body;
    try {
      await pool.query(
        'UPDATE handbook_subsections SET title = COALESCE($1, title), content = COALESCE($2, content), updated_at = NOW() WHERE id = $3',
        [title, content, req.params.id]
      );
      await pool.query(
        'INSERT INTO audit_log (user_id, action, target_type, target_id, details) VALUES ($1, $2, $3, $4, $5)',
        [req.session.user.id, 'handbook_subsection_update', 'handbook_subsection', req.params.id,
         JSON.stringify({ title })]
      );
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: 'Failed to update subsection' });
    }
  });

  // ===== CMS: DELETE SUBSECTION =====
  router.delete('/api/handbook/subsections/:id', requireAuth, async (req, res) => {
    if (!hasPermission(req.session.user.role, 'Edit Handbook')) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    try {
      await pool.query('DELETE FROM handbook_subsections WHERE id = $1', [req.params.id]);
      await pool.query(
        'INSERT INTO audit_log (user_id, action, target_type, target_id) VALUES ($1, $2, $3, $4)',
        [req.session.user.id, 'handbook_subsection_delete', 'handbook_subsection', req.params.id]
      );
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: 'Failed to delete subsection' });
    }
  });

  // ===== CMS: CREATE QUIZ =====
  router.post('/api/handbook/quizzes', requireAuth, async (req, res) => {
    if (!hasPermission(req.session.user.role, 'Edit Handbook')) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { section_id, title, questions } = req.body;
    if (!section_id || !title || !questions || !questions.length) {
      return res.status(400).json({ error: 'Section, title, and at least one question required' });
    }

    try {
      // Delete existing quiz for this section (replace)
      const existing = await pool.query('SELECT id FROM handbook_quizzes WHERE section_id = $1', [section_id]);
      if (existing.rows.length > 0) {
        await pool.query('DELETE FROM handbook_quizzes WHERE section_id = $1', [section_id]);
      }

      const quizResult = await pool.query(
        'INSERT INTO handbook_quizzes (section_id, title) VALUES ($1, $2) RETURNING id',
        [section_id, title]
      );
      const quizId = quizResult.rows[0].id;

      for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        await pool.query(
          'INSERT INTO quiz_questions (quiz_id, question_type, question_text, options, correct_answer, sort_order) VALUES ($1, $2, $3, $4, $5, $6)',
          [quizId, q.question_type, q.question_text, q.options ? JSON.stringify(q.options) : null, q.correct_answer, i]
        );
      }

      await pool.query(
        'INSERT INTO audit_log (user_id, action, target_type, target_id, details) VALUES ($1, $2, $3, $4, $5)',
        [req.session.user.id, 'quiz_create', 'quiz', quizId,
         JSON.stringify({ section_id, question_count: questions.length })]
      );

      res.json({ ok: true, quiz_id: quizId });
    } catch (err) {
      console.error('Create quiz error:', err);
      res.status(500).json({ error: 'Failed to create quiz' });
    }
  });

  // ===== QUIZ RESULTS (who completed) =====
  router.get('/api/handbook/quiz-results/:quizId', requireAuth, async (req, res) => {
    if (!hasPermission(req.session.user.role, 'Edit Handbook')) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    try {
      const results = await pool.query(
        `SELECT qr.*, u.username, u.role FROM quiz_results qr
         JOIN users u ON u.id = qr.user_id
         WHERE qr.quiz_id = $1
         ORDER BY qr.completed_at DESC`,
        [req.params.quizId]
      );
      res.json({ results: results.rows });
    } catch (err) {
      res.status(500).json({ error: 'Failed to load results' });
    }
  });

  return router;
};
