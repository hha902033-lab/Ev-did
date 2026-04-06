const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');

module.exports = function(pool) {

  // Setup wizard page (Host only, first run)
  router.get('/setup', requireAuth, async (req, res) => {
    if (req.session.user.role !== 'Host') {
      return res.redirect('/dashboard');
    }
    // Check if already complete
    const result = await pool.query("SELECT value FROM site_config WHERE key = 'setup_complete'");
    if (result.rows.length > 0 && result.rows[0].value === 'true') {
      return res.redirect('/dashboard');
    }

    // Load existing config values
    const configResult = await pool.query('SELECT key, value FROM site_config');
    const config = {};
    configResult.rows.forEach(r => { config[r.key] = r.value; });

    res.render('pages/setup', {
      title: 'Setup Wizard',
      user: req.session.user,
      config
    });
  });

  // Setup wizard POST
  router.post('/setup', requireAuth, async (req, res) => {
    if (req.session.user.role !== 'Host') {
      return res.redirect('/dashboard');
    }

    const {
      bot_token, server_id, loa_role_name, retention_days,
      analytics_min_role, new_password
    } = req.body;

    try {
      // Generate API key
      const apiKey = crypto.randomBytes(32).toString('hex');

      // Upsert config values
      const configs = [
        ['bot_token', bot_token || ''],
        ['server_id', server_id || ''],
        ['bot_api_key', apiKey],
        ['loa_role_name', loa_role_name || 'On Leave'],
        ['retention_days', retention_days || '60'],
        ['analytics_min_role', analytics_min_role || 'Senior Administrator'],
        ['bleed_bot_id', '593921296224747521'],
        ['setup_complete', 'true']
      ];

      for (const [key, value] of configs) {
        await pool.query(
          `INSERT INTO site_config (key, value, updated_at) VALUES ($1, $2, NOW())
           ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = NOW()`,
          [key, value]
        );
      }

      // Update admin password if provided
      if (new_password && new_password.length >= 8) {
        const hash = await bcrypt.hash(new_password, 12);
        await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, req.session.user.id]);
      }

      // Audit log
      await pool.query(
        'INSERT INTO audit_log (user_id, action, target_type, details) VALUES ($1, $2, $3, $4)',
        [req.session.user.id, 'setup_complete', 'system', JSON.stringify({ message: 'Setup wizard completed' })]
      );

      // Show API key one time
      res.render('pages/setup-complete', {
        title: 'Setup Complete',
        user: req.session.user,
        apiKey
      });
    } catch (err) {
      console.error('Setup error:', err);
      res.render('pages/setup', {
        title: 'Setup Wizard',
        user: req.session.user,
        config: {},
        error: 'Failed to save settings. Please try again.'
      });
    }
  });

  // Settings page (mirrors setup wizard, always accessible)
  router.get('/settings', requireAuth, async (req, res) => {
    if (req.session.user.role !== 'Host' && req.session.user.role !== 'Community Director' && req.session.user.role !== 'Community Manager') {
      return res.status(403).render('pages/error', {
        title: 'Access Denied', code: 403,
        message: 'Only Community Manager and above can access settings.',
        user: req.session.user
      });
    }

    const configResult = await pool.query('SELECT key, value FROM site_config');
    const config = {};
    configResult.rows.forEach(r => { config[r.key] = r.value; });

    res.render('pages/settings', {
      title: 'Settings',
      user: req.session.user,
      config,
      success: req.query.success || null,
      error: req.query.error || null
    });
  });

  // Settings POST
  router.post('/settings', requireAuth, async (req, res) => {
    if (req.session.user.role !== 'Host' && req.session.user.role !== 'Community Director' && req.session.user.role !== 'Community Manager') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { bot_token, server_id, bleed_bot_id, loa_role_name, retention_days, analytics_min_role, maintenance_mode, maintenance_message } = req.body;

    try {
      const configs = [
        ['bot_token', bot_token],
        ['server_id', server_id],
        ['bleed_bot_id', bleed_bot_id || '593921296224747521'],
        ['loa_role_name', loa_role_name || 'On Leave'],
        ['retention_days', retention_days || '60'],
        ['analytics_min_role', analytics_min_role || 'Senior Administrator'],
        ['maintenance_mode', maintenance_mode === 'on' ? 'true' : 'false'],
        ['maintenance_message', maintenance_message || '']
      ].filter(([k, v]) => v !== undefined);

      for (const [key, value] of configs) {
        await pool.query(
          `INSERT INTO site_config (key, value, updated_at) VALUES ($1, $2, NOW())
           ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = NOW()`,
          [key, value]
        );
      }

      await pool.query(
        'INSERT INTO audit_log (user_id, action, target_type, details) VALUES ($1, $2, $3, $4)',
        [req.session.user.id, 'settings_update', 'system', JSON.stringify({ updated_keys: configs.map(c => c[0]) })]
      );

      res.redirect('/settings?success=Settings saved successfully.');
    } catch (err) {
      console.error('Settings save error:', err);
      res.redirect('/settings?error=Failed to save settings.');
    }
  });

  return router;
};
