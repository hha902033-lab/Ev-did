# 🌙 Living Room HQ

**Staff Management Portal for Jack & AJ's Living Room Discord Community**

A cozy, safe, LGBTQ+ staff management system with automatic mod action logging, real-time chat, handbook CMS, and full Discord bot integration.

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Copy env file and configure
cp .env.example .env
# Edit .env with your DATABASE_URL and SESSION_SECRET

# 3. Start the server
node server.js

# 4. Open in browser
# http://localhost:3000

# 5. Login with default admin account
# Username: admin
# Password: bray
```

## Default Accounts

All pre-seeded staff accounts use password `changeme123` except admin which uses `bray`.

| Username | Role | Password |
|---|---|---|
| admin | Host | bray |
| bryson_g | Community Manager | changeme123 |
| jake8859 | Community Manager | changeme123 |
| wiebevi | Head Administrator | changeme123 |
| *(see SETUP.md for full list)* | | |

## Tech Stack

- **Backend:** Node.js + Express.js + Socket.IO
- **Database:** PostgreSQL
- **Templating:** EJS
- **Auth:** express-session + bcryptjs (12 rounds)
- **Real-time:** Socket.IO
- **No build tools** — runs with `npm install && node server.js`

## Build Parts

This project is delivered in 7 parts:

1. **Foundation** (this build) — Homepage, auth, database, setup wizard, layout, navigation
2. **Handbook** — CMS, search, quizzes
3. **Staff** — Database, profiles, hierarchy
4. **Moderation** — Action log, cases, strikes
5. **Communication** — Chat, announcements, suggestions
6. **Discord Bot** — Message logging, Bleed detection, tracking
7. **Admin & Polish** — Admin panel, analytics, maintenance, PWA

## Deployment

### Render.com
Use the included `render.yaml` blueprint for one-click deployment.

### Termux (Android)
```bash
bash setup-termux.sh
```

## License

Private — Built for Jack & AJ's Living Room community.
