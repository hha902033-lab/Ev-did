// Living Room HQ — Main Server
require('dotenv').config();
const express = require('express');
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session);
const { Pool } = require('pg');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');

const { ROLES, getRoleLevel } = require('./config/roles');
const { requireAuth, requireStaff, maintenanceCheck } = require('./middleware/auth');
const HANDBOOK_SECTIONS = require('./config/handbook-seed');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// ===== DATABASE =====
const dbUrl = process.env.DATABASE_URL || '';
const isRemoteDB = dbUrl.includes('render.com') || dbUrl.includes('neon.tech') || dbUrl.includes('dpg-');

let poolConfig;
if (dbUrl) {
  poolConfig = {
    connectionString: dbUrl,
    ssl: isRemoteDB ? { rejectUnauthorized: false } : false
  };
} else {
  // Local/Termux fallback — connect without specifying user (uses OS user)
  poolConfig = {
    host: process.env.PGHOST || 'localhost',
    port: parseInt(process.env.PGPORT || '5432'),
    database: process.env.PGDATABASE || 'livingroom',
    ssl: false
  };
}
const pool = new Pool(poolConfig);

// ===== EXPRESS CONFIG =====
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Session
const sessionMiddleware = session({
  store: new pgSession({
    pool,
    tableName: 'user_sessions',
    createTableIfMissing: true
  }),
  secret: process.env.SESSION_SECRET || 'living-room-hq-dev-secret-change-me',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production' && isRemoteDB,
    sameSite: 'lax'
  }
});

app.use(sessionMiddleware);

// Share session with Socket.IO
io.engine.use(sessionMiddleware);

// Maintenance check (after session, before routes)
app.use(maintenanceCheck(pool));

// ===== ROUTES =====

// Public routes
app.get('/', (req, res) => {
  if (req.session && req.session.user) return res.redirect('/dashboard');
  res.render('pages/home', { title: 'Home' });
});

// Auth routes
app.use('/', require('./routes/auth')(pool));

// Dashboard
app.use('/', require('./routes/dashboard')(pool));

// Setup & Settings
app.use('/', require('./routes/setup')(pool));

// Bot API
app.use('/', require('./routes/api')(pool, io));

// Notifications API
app.use('/', require('./routes/notifications')(pool));

// Handbook routes (Part 2)
app.use('/', require('./routes/handbook')(pool));

// Staff, Hierarchy, Permissions routes (Part 3)
app.use('/', require('./routes/staff')(pool));

// LOA routes (Part 3)
app.use('/', require('./routes/loa')(pool));

// Moderation routes (Part 4)
app.use('/', require('./routes/moderation')(pool));

// Cases routes (Part 4)
app.use('/', require('./routes/cases')(pool));

// Audit log routes (Part 4)
app.use('/', require('./routes/audit')(pool));

// Chat routes (Part 5) — needs io for Socket.IO
app.use('/', require('./routes/chat')(pool, io));

// Announcements routes (Part 5)
app.use('/', require('./routes/announcements')(pool));

// Suggestions routes (Part 5)
app.use('/', require('./routes/suggestions')(pool));

// Maintenance page
app.get('/maintenance', (req, res) => {
  res.render('pages/maintenance', { title: 'Maintenance', message: 'Living Room HQ is currently undergoing maintenance.', user: null });
});

// ===== PLACEHOLDER ROUTES (Parts 6-7) =====
const placeholderRoutes = [
  '/admin'
];

placeholderRoutes.forEach(route => {
  app.get(route, requireAuth, (req, res) => {
    const titles = {
      '/admin': 'Admin Panel'
    };
    res.render('pages/placeholder', { title: titles[route] || 'Coming Soon', user: req.session.user });
  });
});

// Admin sub-pages placeholders
['/admin/pending', '/admin/online', '/admin/roles', '/admin/rooms',
 '/admin/database', '/admin/notifications', '/admin/maintenance', '/admin/backup'].forEach(route => {
  app.get(route, requireAuth, (req, res) => {
    res.render('pages/placeholder', { title: 'Admin — ' + route.split('/').pop(), user: req.session.user });
  });
});

// ===== ERROR HANDLING =====
// 404
app.use((req, res) => {
  // Auto-report 404s
  pool.query(
    'INSERT INTO admin_alerts (alert_type, message) VALUES ($1, $2)',
    ['error_404', `404 Not Found: ${req.method} ${req.originalUrl}`]
  ).catch(() => {});

  res.status(404).render('pages/error', {
    title: 'Not Found',
    code: 404,
    message: 'The page you\'re looking for doesn\'t exist or has been moved.',
    user: req.session ? req.session.user : null
  });
});

// 500
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  pool.query(
    'INSERT INTO admin_alerts (alert_type, message) VALUES ($1, $2)',
    ['error_500', `500 Error: ${err.message} at ${req.method} ${req.originalUrl}`]
  ).catch(() => {});

  res.status(500).render('pages/error', {
    title: 'Server Error',
    code: 500,
    message: 'Something went wrong on our end. The admin has been notified.',
    user: req.session ? req.session.user : null
  });
});

// ===== SOCKET.IO =====
io.on('connection', (socket) => {
  const session = socket.request.session;
  if (session && session.user) {
    socket.join(`user-${session.user.id}`);
    // Update online status
    pool.query('UPDATE users SET is_online = true, last_seen = NOW() WHERE id = $1', [session.user.id]).catch(() => {});
  }

  socket.on('disconnect', () => {
    if (session && session.user) {
      pool.query('UPDATE users SET is_online = false, last_seen = NOW() WHERE id = $1', [session.user.id]).catch(() => {});
    }
  });
});

// ===== DATABASE INIT =====
async function initDatabase() {
  const client = await pool.connect();
  try {
    // Run schema
    const schema = fs.readFileSync(path.join(__dirname, 'config', 'schema.sql'), 'utf-8');
    await client.query(schema);
    console.log('✓ Database schema initialized');

    // Seed default chat rooms
    const roomCheck = await client.query('SELECT COUNT(*) FROM chat_rooms');
    if (parseInt(roomCheck.rows[0].count) === 0) {
      await client.query(`
        INSERT INTO chat_rooms (name, min_role, is_default) VALUES
          ('General', 'Trial Staff', true),
          ('Moderation Discussion', 'Junior Staff', true),
          ('Admin', 'Junior Administrator', true),
          ('Leadership', 'Community Manager', true),
          ('Suggestions', 'Trial Staff', true)
      `);
      console.log('✓ Default chat rooms created');
    }

    // Seed staff members
    const staffSeed = [
      { username: 'admin', discord_username: 'braylynx123', discord_id: '1463278009497686322', role: 'Host', password: 'bray', hire_date: '2026-01-20', dept1: 'Executive Leadership', dept2: 'Community Strategy & Governance' },
      { username: 'bryson_g', discord_username: 'Bryson_G_', discord_id: '406609914807713793', role: 'Community Manager', password: 'changeme123', hire_date: '2026-03-28', dept1: 'Community Operations', dept2: 'Staff Management' },
      { username: 'jake8859', discord_username: 'jake_8859', discord_id: '1193965482852765847', role: 'Community Manager', password: 'changeme123', hire_date: '2026-02-11', dept1: 'Community Operations', dept2: 'Engagement' },
      { username: 'jojo9908', discord_username: 'Jojo9908', discord_id: '552267476159823883', role: 'Community Manager', password: 'changeme123', hire_date: '2026-03-29', dept1: 'Community Operations', dept2: 'Engagement' },
      { username: 'nellk2026', discord_username: 'nellk2026', discord_id: '1395973727723851929', role: 'Community Advisor', password: 'changeme123', hire_date: '2026-02-17', dept1: 'Advisor & Strategy', dept2: 'Policy Review' },
      { username: 'wiebevi', discord_username: 'wiebevi', discord_id: '751427486125916160', role: 'Head Administrator', password: 'changeme123', hire_date: '2026-02-14', dept1: 'Administration', dept2: 'Moderation/Events/Support' },
      { username: 'kendallkingofdiva', discord_username: 'kendallkingofdiva_22', discord_id: '628294552729681923', role: 'Senior Administrator', password: 'changeme123', hire_date: '2026-02-15', dept1: 'Moderation', dept2: 'Policy Enforcement' },
      { username: 'kipstar', discord_username: '.kip_star.', discord_id: '1081361467011506226', role: 'Junior Administrator', password: 'changeme123', hire_date: '2026-03-28', dept1: 'Moderation', dept2: 'Rule Enforcement' },
      { username: 'bluesky8135', discord_username: 'Bluesky8135', discord_id: '883090492470997002', role: 'Lead Staff', password: 'changeme123', hire_date: '2026-02-14', dept1: 'Moderation', dept2: 'Staff Oversight' },
      { username: 'sg113622', discord_username: 'sg113622', discord_id: '1271282320502030349', role: 'Lead Staff', password: 'changeme123', hire_date: '2026-02-14', dept1: 'Moderation', dept2: 'Staff Support' },
      { username: 'hayvxn', discord_username: 'hayvxn', discord_id: '1430196992247861394', role: 'Senior Staff', password: 'changeme123', hire_date: '2026-04-02', dept1: 'Moderation', dept2: 'Community Safety' },
      { username: 'harwavy', discord_username: 'harwavy', discord_id: '1238122144655872091', role: 'Senior Staff', password: 'changeme123', hire_date: '2026-03-29', dept1: 'Moderation', dept2: 'Community Safety' },
      { username: 'atticus0086', discord_username: 'atticus0086', discord_id: '1344127963389628547', role: 'Senior Staff', password: 'changeme123', hire_date: '2026-04-01', dept1: 'Moderation', dept2: 'Community Safety' },
      { username: 'angelus0598', discord_username: 'angelus0598', discord_id: '1459150966149611530', role: 'Junior Staff', password: 'changeme123', hire_date: '2026-04-02', dept1: 'Moderation', dept2: 'Member Support' },
      { username: 'henchong', discord_username: 'henchong', discord_id: '399647739669118986', role: 'Staff Intern', password: 'changeme123', hire_date: '2026-03-29', dept1: 'Support', dept2: 'Moderation' }
    ];

    for (const staff of staffSeed) {
      const exists = await client.query(
        'SELECT id FROM users WHERE discord_id = $1 OR username = $2',
        [staff.discord_id, staff.username]
      );
      if (exists.rows.length === 0) {
        const hash = await bcrypt.hash(staff.password, 12);
        await client.query(
          `INSERT INTO users (username, discord_username, discord_id, password_hash, role, status, hire_date, primary_department, secondary_department)
           VALUES ($1, $2, $3, $4, $5, 'Active', $6, $7, $8)
           ON CONFLICT (username) DO NOTHING`,
          [staff.username, staff.discord_username, staff.discord_id, hash, staff.role, staff.hire_date, staff.dept1, staff.dept2]
        );
      }
    }
    console.log('✓ Staff members seeded');

    // Seed handbook
    const handbookCheck = await client.query('SELECT COUNT(*) FROM handbook_sections');
    if (parseInt(handbookCheck.rows[0].count) === 0) {
      for (const section of HANDBOOK_SECTIONS) {
        const sResult = await client.query(
          'INSERT INTO handbook_sections (section_number, title, icon, sort_order) VALUES ($1, $2, $3, $4) RETURNING id',
          [section.section_number, section.title, section.icon, section.section_number]
        );
        const sectionId = sResult.rows[0].id;
        for (let i = 0; i < section.subsections.length; i++) {
          const sub = section.subsections[i];
          await client.query(
            'INSERT INTO handbook_subsections (section_id, subsection_id, title, content, sort_order) VALUES ($1, $2, $3, $4, $5)',
            [sectionId, sub.id, sub.title, sub.content, i]
          );
        }
      }
      console.log('✓ Handbook content seeded');
    }

    console.log('✓ Database initialization complete');
  } catch (err) {
    console.error('Database init error:', err.message);
  } finally {
    client.release();
  }
}

// ===== START SERVER =====
const PORT = process.env.PORT || 3000;

initDatabase().then(() => {
  server.listen(PORT, () => {
    console.log(`\n🌙 Living Room HQ running on port ${PORT}`);
    console.log(`   http://localhost:${PORT}`);
    console.log(`   Default login: admin / bray\n`);
  });
}).catch(err => {
  console.error('Failed to start:', err);
  // Start anyway — DB might connect later
  server.listen(PORT, () => {
    console.log(`🌙 Living Room HQ running on port ${PORT} (DB connection pending)`);
  });
});
