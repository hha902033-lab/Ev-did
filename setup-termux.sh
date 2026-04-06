#!/bin/bash
# Living Room HQ — Termux Setup Script
# Run: bash setup-termux.sh

echo ""
echo "🌙 Living Room HQ — Termux Setup"
echo "================================="
echo ""

# Step 1: Mirror advice
echo "📡 If you see mirror errors, run this first:"
echo "   termux-change-repo"
echo "   (select a nearby mirror group, then re-run this script)"
echo ""

# Step 2: Install packages one at a time (avoids OOM kills)
echo "📦 Installing Node.js..."
pkg install -y nodejs-lts 2>/dev/null || pkg install -y nodejs 2>/dev/null
if ! command -v node &> /dev/null; then
  echo "❌ Node.js failed. Try manually: pkg install nodejs-lts"
  exit 1
fi
echo "   ✓ Node.js $(node --version)"

echo ""
echo "📦 Installing PostgreSQL..."
pkg install -y postgresql 2>/dev/null
if ! command -v pg_ctl &> /dev/null; then
  echo "❌ PostgreSQL failed. Try manually: pkg install postgresql"
  exit 1
fi
echo "   ✓ PostgreSQL installed"

# Step 3: Initialize PostgreSQL
echo ""
echo "🗄️  Setting up database..."
PG_DIR="$PREFIX/var/lib/postgresql"

if [ ! -d "$PG_DIR" ]; then
  echo "   Initializing data directory..."
  mkdir -p "$PG_DIR"
  initdb "$PG_DIR" 2>/dev/null
fi

# Start PostgreSQL (if not already running)
pg_ctl -D "$PG_DIR" -l "$PG_DIR/logfile" status &>/dev/null
if [ $? -ne 0 ]; then
  echo "   Starting PostgreSQL..."
  pg_ctl -D "$PG_DIR" -l "$PG_DIR/logfile" start
  sleep 2
fi

# Create database (ignore if exists)
createdb livingroom 2>/dev/null
echo "   ✓ Database 'livingroom' ready"

# Step 4: Install Node dependencies
echo ""
echo "📦 Installing npm dependencies (this may take a minute)..."
npm install --production 2>&1 | tail -5
echo "   ✓ Done"

# Step 5: Create .env
if [ ! -f .env ]; then
  RAND_SECRET=$(head -c 32 /dev/urandom | base64 | tr -d '=/+' | head -c 48)
  cat > .env << EOF
# Termux uses individual PG vars (no user needed — uses OS user)
PGHOST=localhost
PGPORT=5432
PGDATABASE=livingroom
SESSION_SECRET=$RAND_SECRET
PORT=3000
NODE_ENV=development
EOF
  echo ""
  echo "   ✓ Created .env with random session secret"
fi

echo ""
echo "==========================================="
echo "✅ Setup complete!"
echo ""
echo "   Start the server:"
echo "     node server.js"
echo ""
echo "   Open in browser:"
echo "     http://localhost:3000"
echo ""
echo "   Login: admin / bray"
echo ""
echo "   Stop database later:"
echo "     pg_ctl -D $PG_DIR stop"
echo "==========================================="
