const { getRoleLevel, isHostOrCD } = require('../config/roles');

// Require authentication
function requireAuth(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.redirect('/login');
  }
  // Check if user is pending
  if (req.session.user.status === 'Pending') {
    req.session.destroy();
    return res.redirect('/login?error=pending');
  }
  // Force password change
  if (req.session.forcePasswordChange && !req.path.startsWith('/profile/change-password') && !req.path.startsWith('/logout')) {
    return res.redirect('/profile/change-password');
  }
  res.locals.user = req.session.user;
  next();
}

// Require minimum role level
function requireRole(minLevel) {
  return (req, res, next) => {
    if (!req.session || !req.session.user) {
      return res.redirect('/login');
    }
    const userLevel = getRoleLevel(req.session.user.role);
    if (userLevel < minLevel) {
      return res.status(403).render('pages/error', {
        title: 'Access Denied',
        code: 403,
        message: 'You do not have permission to access this page.',
        user: req.session.user
      });
    }
    res.locals.user = req.session.user;
    next();
  };
}

// Require staff (level 1+)
function requireStaff(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.redirect('/login');
  }
  const userLevel = getRoleLevel(req.session.user.role);
  if (userLevel < 1) {
    return res.status(403).render('pages/error', {
      title: 'Staff Only',
      code: 403,
      message: 'This page is only accessible to staff members.',
      user: req.session.user
    });
  }
  res.locals.user = req.session.user;
  next();
}

// Maintenance mode check
function maintenanceCheck(pool) {
  return async (req, res, next) => {
    // Skip for public routes, login, and static files
    const skipPaths = ['/', '/login', '/signup', '/maintenance'];
    if (skipPaths.includes(req.path) || req.path.startsWith('/css') || req.path.startsWith('/js') || req.path.startsWith('/images')) {
      return next();
    }

    try {
      const result = await pool.query("SELECT value FROM site_config WHERE key = 'maintenance_mode'");
      if (result.rows.length > 0 && result.rows[0].value === 'true') {
        // Host and CD can still access
        if (req.session && req.session.user && isHostOrCD(req.session.user.role)) {
          return next();
        }
        // Check for scheduled maintenance windows
        const windowResult = await pool.query(
          "SELECT message FROM maintenance_windows WHERE is_active = true AND start_time <= NOW() AND end_time >= NOW() LIMIT 1"
        );
        const msg = windowResult.rows.length > 0
          ? windowResult.rows[0].message
          : 'Living Room HQ is currently undergoing maintenance. Please check back soon.';

        return res.status(503).render('pages/maintenance', {
          title: 'Maintenance',
          message: msg,
          user: req.session ? req.session.user : null
        });
      }
    } catch (err) {
      // If config table doesn't exist yet, skip
    }
    next();
  };
}

// Bot API key auth
function requireApiKey(pool) {
  return async (req, res, next) => {
    const apiKey = req.headers['x-api-key'];
    if (!apiKey) {
      return res.status(401).json({ error: 'Missing API key' });
    }
    try {
      const result = await pool.query("SELECT value FROM site_config WHERE key = 'bot_api_key'");
      if (result.rows.length === 0 || result.rows[0].value !== apiKey) {
        return res.status(403).json({ error: 'Invalid API key' });
      }
      next();
    } catch (err) {
      return res.status(500).json({ error: 'Server error' });
    }
  };
}

module.exports = { requireAuth, requireRole, requireStaff, maintenanceCheck, requireApiKey };
