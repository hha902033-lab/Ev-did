const express = require('express');
const bcrypt = require('bcryptjs');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { getRoleLevel } = require('../config/roles');

module.exports = function(pool) {

  // Login page
  router.get('/login', (req, res) => {
    if (req.session && req.session.user) return res.redirect('/dashboard');
    res.render('pages/login', { title: 'Login', error: req.query.error || null, user: null });
  });

  // Login POST
  router.post('/login', async (req, res) => {
    const { username, password } = req.body;
    try {
      const result = await pool.query('SELECT * FROM users WHERE username = $1', [username]);
      if (result.rows.length === 0) {
        return res.render('pages/login', { title: 'Login', error: 'Invalid username or password.', user: null });
      }
      const user = result.rows[0];

      const valid = await bcrypt.compare(password, user.password_hash);
      if (!valid) {
        return res.render('pages/login', { title: 'Login', error: 'Invalid username or password.', user: null });
      }

      if (user.status === 'Pending') {
        return res.render('pages/login', { title: 'Login', error: 'Your account is pending verification by an admin.', user: null });
      }
      if (user.status === 'Rejected') {
        return res.render('pages/login', { title: 'Login', error: 'Your account has been rejected.', user: null });
      }

      // Update online status and last login
      await pool.query('UPDATE users SET is_online = true, last_login = NOW(), last_seen = NOW() WHERE id = $1', [user.id]);

      // Log login
      await pool.query('INSERT INTO login_log (user_id) VALUES ($1)', [user.id]);

      // Set session
      req.session.user = {
        id: user.id,
        username: user.username,
        discord_username: user.discord_username,
        discord_id: user.discord_id,
        role: user.role,
        status: user.status,
        avatar_url: user.custom_avatar || user.avatar_url,
        pronouns: user.pronouns,
        bio: user.bio
      };

      // Check if Host needs setup wizard
      const setupResult = await pool.query("SELECT value FROM site_config WHERE key = 'setup_complete'");
      if (user.role === 'Host' && (setupResult.rows.length === 0 || setupResult.rows[0].value !== 'true')) {
        return res.redirect('/setup');
      }

      // Force password change if using default password
      const isDefault = await bcrypt.compare('changeme123', user.password_hash) || await bcrypt.compare('Changeme', user.password_hash) || await bcrypt.compare('bray', user.password_hash);
      if (isDefault && user.role !== 'Host') {
        req.session.forcePasswordChange = true;
        return res.redirect('/profile/change-password');
      }

      // Audit log
      await pool.query(
        'INSERT INTO audit_log (user_id, action, target_type, target_id, details) VALUES ($1, $2, $3, $4, $5)',
        [user.id, 'login', 'user', user.id, JSON.stringify({ username: user.username })]
      );

      res.redirect('/dashboard');
    } catch (err) {
      console.error('Login error:', err);
      res.render('pages/login', { title: 'Login', error: 'An error occurred. Please try again.', user: null });
    }
  });

  // Signup page
  router.get('/signup', (req, res) => {
    if (req.session && req.session.user) return res.redirect('/dashboard');
    res.render('pages/signup', { title: 'Sign Up', error: null, success: null, user: null });
  });

  // Signup POST
  router.post('/signup', async (req, res) => {
    const { username, discord_username, discord_id, password, confirm_password } = req.body;

    if (!username || !discord_username || !password) {
      return res.render('pages/signup', { title: 'Sign Up', error: 'All fields are required.', success: null, user: null });
    }
    if (password.length < 8) {
      return res.render('pages/signup', { title: 'Sign Up', error: 'Password must be at least 8 characters.', success: null, user: null });
    }
    if (password !== confirm_password) {
      return res.render('pages/signup', { title: 'Sign Up', error: 'Passwords do not match.', success: null, user: null });
    }

    try {
      // Check if username exists
      const existing = await pool.query('SELECT id FROM users WHERE username = $1 OR discord_id = $2', [username, discord_id || null]);
      if (existing.rows.length > 0) {
        return res.render('pages/signup', { title: 'Sign Up', error: 'Username or Discord ID already registered.', success: null, user: null });
      }

      const hash = await bcrypt.hash(password, 12);
      await pool.query(
        'INSERT INTO users (username, discord_username, discord_id, password_hash, status) VALUES ($1, $2, $3, $4, $5)',
        [username, discord_username, discord_id || null, hash, 'Pending']
      );

      // Create admin alert
      await pool.query(
        'INSERT INTO admin_alerts (alert_type, message) VALUES ($1, $2)',
        ['new_signup', `New signup: ${username} (Discord: ${discord_username}) is awaiting verification.`]
      );

      res.render('pages/signup', { title: 'Sign Up', error: null, success: 'Account created! An admin will verify your account soon.', user: null });
    } catch (err) {
      console.error('Signup error:', err);
      res.render('pages/signup', { title: 'Sign Up', error: 'An error occurred. Please try again.', success: null, user: null });
    }
  });

  // Logout
  router.get('/logout', async (req, res) => {
    if (req.session && req.session.user) {
      try {
        await pool.query('UPDATE users SET is_online = false, last_seen = NOW() WHERE id = $1', [req.session.user.id]);
      } catch (err) { /* ignore */ }
    }
    req.session.destroy(() => {
      res.redirect('/');
    });
  });

  // Profile page
  router.get('/profile', requireAuth, async (req, res) => {
    try {
      const userResult = await pool.query('SELECT * FROM users WHERE id = $1', [req.session.user.id]);
      const loginResult = await pool.query(
        'SELECT login_at FROM login_log WHERE user_id = $1 ORDER BY login_at DESC LIMIT 20',
        [req.session.user.id]
      );
      res.render('pages/profile', {
        title: 'My Profile',
        user: req.session.user,
        profile: userResult.rows[0],
        logins: loginResult.rows,
        success: req.query.success || null,
        error: req.query.error || null
      });
    } catch (err) {
      console.error('Profile error:', err);
      res.redirect('/dashboard');
    }
  });

  // Profile update POST
  router.post('/profile', requireAuth, async (req, res) => {
    const { bio, pronouns, timezone, custom_avatar } = req.body;
    try {
      await pool.query(
        'UPDATE users SET bio = $1, pronouns = $2, timezone = $3, custom_avatar = $4 WHERE id = $5',
        [bio || null, pronouns || null, timezone || null, custom_avatar || null, req.session.user.id]
      );
      // Update session
      req.session.user.bio = bio;
      req.session.user.pronouns = pronouns;
      if (custom_avatar) req.session.user.avatar_url = custom_avatar;

      await pool.query(
        'INSERT INTO audit_log (user_id, action, target_type, target_id) VALUES ($1, $2, $3, $4)',
        [req.session.user.id, 'profile_update', 'user', req.session.user.id]
      );

      res.redirect('/profile?success=Profile updated successfully.');
    } catch (err) {
      console.error('Profile update error:', err);
      res.redirect('/profile?error=Failed to update profile.');
    }
  });

  // Password change POST
  router.post('/profile/password', requireAuth, async (req, res) => {
    const { current_password, new_password, confirm_password } = req.body;

    if (new_password.length < 8) {
      return res.redirect('/profile?error=New password must be at least 8 characters.');
    }
    if (new_password !== confirm_password) {
      return res.redirect('/profile?error=New passwords do not match.');
    }

    try {
      const result = await pool.query('SELECT password_hash FROM users WHERE id = $1', [req.session.user.id]);
      const valid = await bcrypt.compare(current_password, result.rows[0].password_hash);
      if (!valid) {
        return res.redirect('/profile?error=Current password is incorrect.');
      }
      const hash = await bcrypt.hash(new_password, 12);
      await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, req.session.user.id]);
      res.redirect('/profile?success=Password changed successfully.');
    } catch (err) {
      console.error('Password change error:', err);
      res.redirect('/profile?error=Failed to change password.');
    }
  });

  // Forced password change page (first login with default password)
  router.get('/profile/change-password', (req, res) => {
    if (!req.session || !req.session.user) return res.redirect('/login');
    res.render('pages/force-password', {
      title: 'Change Your Password',
      user: req.session.user,
      error: req.query.error || null
    });
  });

  router.post('/profile/change-password', async (req, res) => {
    if (!req.session || !req.session.user) return res.redirect('/login');
    const { new_password, confirm_password } = req.body;
    if (!new_password || new_password.length < 8) {
      return res.redirect('/profile/change-password?error=Password must be at least 8 characters.');
    }
    if (new_password !== confirm_password) {
      return res.redirect('/profile/change-password?error=Passwords do not match.');
    }
    // Don't allow setting it back to default
    if (['changeme123', 'Changeme', 'bray'].includes(new_password)) {
      return res.redirect('/profile/change-password?error=Please choose a different password.');
    }
    try {
      const hash = await bcrypt.hash(new_password, 12);
      await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, req.session.user.id]);
      req.session.forcePasswordChange = false;
      res.redirect('/dashboard');
    } catch (err) {
      res.redirect('/profile/change-password?error=Failed to update password.');
    }
  });

  return router;
};
