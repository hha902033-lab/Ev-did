-- Living Room HQ — Database Schema
-- Run automatically on first start via server.js

-- Users
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(100) UNIQUE NOT NULL,
  discord_username VARCHAR(100) NOT NULL,
  discord_id VARCHAR(50),
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(50) DEFAULT 'Member',
  suggested_role VARCHAR(50),
  status VARCHAR(20) DEFAULT 'Pending',
  hire_date DATE,
  primary_department VARCHAR(100),
  secondary_department VARCHAR(100),
  mentor VARCHAR(100),
  bio TEXT,
  pronouns VARCHAR(50),
  timezone VARCHAR(50),
  avatar_url TEXT,
  custom_avatar TEXT,
  warning_count INT DEFAULT 0,
  strike_count INT DEFAULT 0,
  last_incident_date DATE,
  behavior_trend VARCHAR(50),
  is_online BOOLEAN DEFAULT false,
  last_seen TIMESTAMP DEFAULT NOW(),
  last_login TIMESTAMP,
  dashboard_layout JSONB DEFAULT '{}',
  created_at TIMESTAMP DEFAULT NOW()
);

-- Sessions (connect-pg-simple)
CREATE TABLE IF NOT EXISTS user_sessions (
  sid VARCHAR PRIMARY KEY,
  sess JSON NOT NULL,
  expire TIMESTAMP(6) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_session_expire ON user_sessions(expire);

-- Login Log
CREATE TABLE IF NOT EXISTS login_log (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  login_at TIMESTAMP DEFAULT NOW()
);

-- Site Config
CREATE TABLE IF NOT EXISTS site_config (
  key VARCHAR(100) PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMP DEFAULT NOW()
);

-- LOA Requests
CREATE TABLE IF NOT EXISTS loa_requests (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status VARCHAR(20) DEFAULT 'Pending',
  reviewed_by INT REFERENCES users(id),
  reviewed_at TIMESTAMP,
  notes TEXT,
  reminder_sent BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Mod Actions
CREATE TABLE IF NOT EXISTS mod_actions (
  id SERIAL PRIMARY KEY,
  target_discord_id VARCHAR(50),
  target_username VARCHAR(100),
  action_type VARCHAR(50) NOT NULL,
  reason TEXT,
  moderator VARCHAR(100),
  moderator_discord_id VARCHAR(50),
  source VARCHAR(50) DEFAULT 'bot',
  notes TEXT,
  evidence_urls TEXT[],
  case_id INT,
  no_reason_alert BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Cases
CREATE TABLE IF NOT EXISTS cases (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  status VARCHAR(30) DEFAULT 'Open',
  target_discord_id VARCHAR(50),
  target_username VARCHAR(100),
  created_by INT REFERENCES users(id),
  assigned_to INT REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Case Comments
CREATE TABLE IF NOT EXISTS case_comments (
  id SERIAL PRIMARY KEY,
  case_id INT REFERENCES cases(id) ON DELETE CASCADE,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  evidence_url TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Strikes
CREATE TABLE IF NOT EXISTS strikes (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  issued_by INT REFERENCES users(id),
  reason TEXT NOT NULL,
  expires_at TIMESTAMP,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Chat Rooms
CREATE TABLE IF NOT EXISTS chat_rooms (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  min_role VARCHAR(50) DEFAULT 'Trial Staff',
  is_default BOOLEAN DEFAULT false,
  created_by INT REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW()
);

-- Chat Messages
CREATE TABLE IF NOT EXISTS chat_messages (
  id SERIAL PRIMARY KEY,
  room_id INT REFERENCES chat_rooms(id) ON DELETE CASCADE,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  reply_to INT REFERENCES chat_messages(id),
  is_pinned BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Chat Reactions
CREATE TABLE IF NOT EXISTS chat_reactions (
  id SERIAL PRIMARY KEY,
  message_id INT REFERENCES chat_messages(id) ON DELETE CASCADE,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  emoji VARCHAR(20) NOT NULL,
  UNIQUE(message_id, user_id, emoji)
);

-- Chat Read Receipts
CREATE TABLE IF NOT EXISTS chat_read_receipts (
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  room_id INT REFERENCES chat_rooms(id) ON DELETE CASCADE,
  last_read_message_id INT,
  updated_at TIMESTAMP DEFAULT NOW(),
  PRIMARY KEY(user_id, room_id)
);

-- Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(50) NOT NULL,
  title VARCHAR(200) NOT NULL,
  message TEXT,
  link VARCHAR(500),
  is_read BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Admin Alerts
CREATE TABLE IF NOT EXISTS admin_alerts (
  id SERIAL PRIMARY KEY,
  alert_type VARCHAR(50) NOT NULL,
  message TEXT NOT NULL,
  related_id INT,
  is_read BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Announcements
CREATE TABLE IF NOT EXISTS announcements (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  content TEXT NOT NULL,
  category VARCHAR(50),
  tags TEXT[],
  is_pinned BOOLEAN DEFAULT false,
  author_id INT REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Announcement Comments
CREATE TABLE IF NOT EXISTS announcement_comments (
  id SERIAL PRIMARY KEY,
  announcement_id INT REFERENCES announcements(id) ON DELETE CASCADE,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Handbook Sections
CREATE TABLE IF NOT EXISTS handbook_sections (
  id SERIAL PRIMARY KEY,
  section_number INT NOT NULL,
  title VARCHAR(200) NOT NULL,
  icon VARCHAR(10) DEFAULT '🌙',
  sort_order INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Handbook Subsections
CREATE TABLE IF NOT EXISTS handbook_subsections (
  id SERIAL PRIMARY KEY,
  section_id INT REFERENCES handbook_sections(id) ON DELETE CASCADE,
  subsection_id VARCHAR(20) NOT NULL,
  title VARCHAR(200) NOT NULL,
  content TEXT NOT NULL,
  sort_order INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Handbook Quizzes
CREATE TABLE IF NOT EXISTS handbook_quizzes (
  id SERIAL PRIMARY KEY,
  section_id INT REFERENCES handbook_sections(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Quiz Questions
CREATE TABLE IF NOT EXISTS quiz_questions (
  id SERIAL PRIMARY KEY,
  quiz_id INT REFERENCES handbook_quizzes(id) ON DELETE CASCADE,
  question_type VARCHAR(20) NOT NULL,
  question_text TEXT NOT NULL,
  options JSONB,
  correct_answer TEXT NOT NULL,
  sort_order INT DEFAULT 0
);

-- Quiz Results
CREATE TABLE IF NOT EXISTS quiz_results (
  id SERIAL PRIMARY KEY,
  quiz_id INT REFERENCES handbook_quizzes(id) ON DELETE CASCADE,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  score INT,
  total INT,
  answers JSONB,
  completed_at TIMESTAMP DEFAULT NOW()
);

-- Daily Task Completions
CREATE TABLE IF NOT EXISTS daily_task_completions (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  task_key VARCHAR(100) NOT NULL,
  completed_date DATE DEFAULT CURRENT_DATE,
  UNIQUE(user_id, task_key, completed_date)
);

-- Suggestions
CREATE TABLE IF NOT EXISTS suggestions (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  status VARCHAR(30) DEFAULT 'Pending',
  admin_response TEXT,
  reviewed_by INT REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW()
);

-- Discord Message Log
CREATE TABLE IF NOT EXISTS discord_messages (
  id SERIAL PRIMARY KEY,
  message_id VARCHAR(50) NOT NULL,
  channel_id VARCHAR(50) NOT NULL,
  channel_name VARCHAR(100),
  author_id VARCHAR(50) NOT NULL,
  author_username VARCHAR(100),
  content TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_discord_messages_author ON discord_messages(author_id);
CREATE INDEX IF NOT EXISTS idx_discord_messages_date ON discord_messages(created_at);

-- Discord Message Stats (kept after purge)
CREATE TABLE IF NOT EXISTS discord_message_stats (
  id SERIAL PRIMARY KEY,
  author_id VARCHAR(50) NOT NULL,
  channel_id VARCHAR(50),
  message_date DATE NOT NULL,
  message_count INT DEFAULT 0,
  UNIQUE(author_id, channel_id, message_date)
);

-- Discord Audit Events
CREATE TABLE IF NOT EXISTS discord_audit_events (
  id SERIAL PRIMARY KEY,
  event_type VARCHAR(50) NOT NULL,
  target_id VARCHAR(50),
  target_username VARCHAR(100),
  executor_id VARCHAR(50),
  executor_username VARCHAR(100),
  details JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Discord Members
CREATE TABLE IF NOT EXISTS discord_members (
  id SERIAL PRIMARY KEY,
  discord_id VARCHAR(50) UNIQUE NOT NULL,
  username VARCHAR(100),
  display_name VARCHAR(100),
  avatar_url TEXT,
  roles JSONB DEFAULT '[]',
  joined_at TIMESTAMP,
  is_in_server BOOLEAN DEFAULT true,
  last_message_at TIMESTAMP,
  total_messages INT DEFAULT 0,
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Discord Member History
CREATE TABLE IF NOT EXISTS discord_member_history (
  id SERIAL PRIMARY KEY,
  discord_id VARCHAR(50) NOT NULL,
  event_type VARCHAR(20) NOT NULL,
  reason VARCHAR(50),
  created_at TIMESTAMP DEFAULT NOW()
);

-- Audit Log (site forensic trail)
CREATE TABLE IF NOT EXISTS audit_log (
  id SERIAL PRIMARY KEY,
  user_id INT,
  action VARCHAR(100) NOT NULL,
  target_type VARCHAR(50),
  target_id INT,
  details JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Maintenance Windows
CREATE TABLE IF NOT EXISTS maintenance_windows (
  id SERIAL PRIMARY KEY,
  start_time TIMESTAMP NOT NULL,
  end_time TIMESTAMP NOT NULL,
  message TEXT,
  is_active BOOLEAN DEFAULT false,
  created_by INT REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW()
);

-- Notification Config
CREATE TABLE IF NOT EXISTS notification_config (
  id SERIAL PRIMARY KEY,
  role VARCHAR(50) NOT NULL,
  event_type VARCHAR(50) NOT NULL,
  enabled BOOLEAN DEFAULT true,
  UNIQUE(role, event_type)
);

-- Default Chat Rooms (inserted only if table is empty)
-- Handled in server.js seed logic
