# 🌙 Living Room HQ — Setup Guide

## Prerequisites

- **Node.js 18+** (check with `node --version`)
- **PostgreSQL** (any recent version)
- A Discord bot token (from Discord Developer Portal)

## Step-by-Step Setup

### 1. Database Setup

**Option A: Local PostgreSQL**
```bash
# Create the database
createdb livingroom

# Your DATABASE_URL will be:
# postgresql://localhost:5432/livingroom
```

**Option B: Render.com (Free Tier)**
1. Go to render.com → New → PostgreSQL
2. Copy the "External Database URL"
3. Use that as your DATABASE_URL

**Option C: Neon.tech (Free Tier)**
1. Go to neon.tech → Create Project
2. Copy the connection string
3. Use that as your DATABASE_URL

### 2. Environment Configuration

```bash
cp .env.example .env
```

Edit `.env`:
```
DATABASE_URL=postgresql://localhost:5432/livingroom
SESSION_SECRET=your-random-secret-string-here
PORT=3000
```

Generate a session secret:
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

### 3. Install & Run

```bash
npm install
node server.js
```

The server will:
- Create all database tables automatically
- Seed the 15 pre-configured staff accounts
- Seed all 12 handbook sections
- Create 5 default chat rooms

### 4. First Login

1. Open `http://localhost:3000`
2. Login as `admin` / `bray`
3. You'll be redirected to the **Setup Wizard**
4. Fill in your Discord bot token and server ID
5. **SAVE THE API KEY** — it's shown only once

### 5. Deploy to Render.com

1. Push code to GitHub
2. On Render: New → Blueprint → Connect your repo
3. Render will auto-create the web service + database
4. Set `SESSION_SECRET` in environment variables
5. Deploy!

## Pre-Seeded Staff Accounts

| Username | Discord | Role | Password |
|---|---|---|---|
| admin | braylynx123 | Host | bray |
| bryson_g | Bryson_G_ | Community Manager | changeme123 |
| jake8859 | jake_8859 | Community Manager | changeme123 |
| jojo9908 | Jojo9908 | Community Manager | changeme123 |
| nellk2026 | nellk2026 | Community Advisor | changeme123 |
| wiebevi | wiebevi | Head Administrator | changeme123 |
| kendallkingofdiva | kendallkingofdiva_22 | Senior Administrator | changeme123 |
| kipstar | .kip_star. | Junior Administrator | changeme123 |
| bluesky8135 | Bluesky8135 | Lead Staff | changeme123 |
| sg113622 | sg113622 | Lead Staff | changeme123 |
| hayvxn | hayvxn | Senior Staff | changeme123 |
| harwavy | harwavy | Senior Staff | changeme123 |
| atticus0086 | atticus0086 | Senior Staff | changeme123 |
| angelus0598 | angelus0598 | Junior Staff | changeme123 |
| henchong | henchong | Staff Intern | changeme123 |

## Troubleshooting

**"relation does not exist" errors:**
The schema creates automatically on first start. If you see errors, check your DATABASE_URL is correct.

**Can't connect to database:**
- Local: Make sure PostgreSQL is running (`pg_isready`)
- Remote: Check the connection string includes SSL params

**Session not persisting:**
Make sure SESSION_SECRET is set in your .env file.

**Render free tier spinning down:**
The free tier spins down after 15 minutes of inactivity. First request after spin-down takes ~30 seconds.
