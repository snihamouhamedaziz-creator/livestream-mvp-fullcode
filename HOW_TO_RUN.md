# 🎥 LiveStream MVP — HOW TO RUN

## Prerequisites
- Node.js 18+ → https://nodejs.org
- MongoDB running locally → https://www.mongodb.com/try/download/community
  OR use MongoDB Atlas (free cloud): https://cloud.mongodb.com

---

## ⚡ Quick Start (3 steps)

### Step 1 — Install dependencies
```bash
cd livestream
npm install                 # installs concurrently at root
npm run install:all         # installs backend + frontend deps
```

### Step 2 — Configure environment
The default `.env` files work out of the box for local development.

**Backend** (`backend/.env`) — defaults are ready:
```
MONGODB_URI=mongodb://localhost:27017/livestream
JWT_SECRET=supersecretjwtkey123changeme
CLIENT_URL=http://localhost:3000
```

**For emails**: by default uses Mailhog (no real emails sent).
To use real email, update `backend/.env`:
```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=you@gmail.com
SMTP_PASS=your_gmail_app_password   # Google → Account → App Passwords
EMAIL_FROM=you@gmail.com
```

### Step 3 — Run
```bash
npm run dev
```
This starts:
- Backend API on http://localhost:4000
- Frontend on http://localhost:3000

---

## 🧪 Test It End-to-End

### As Host:
1. Open http://localhost:3000
2. Register an account → auto-redirects to Dashboard
3. Click **"+ New Stream"** → fill in title → Create
4. On the stream page:
   - Paste email addresses into the **Invite** box → click Send
   - Click **🔴 Go Live** → allow camera/mic access
   - Switch to **Live Monitor** tab to see viewers

### As Invitee (in another browser / incognito):
1. Check your email (or Mailhog at http://localhost:8025)
2. Click the invite link → opens `/invite/{token}`
3. Click **✅ Accept & Watch** → redirects to `/watch/{token}`
4. See the live video stream

---

## 📬 Email in Development (No SMTP needed)

Install Mailhog for local email testing:

**macOS:**
```bash
brew install mailhog
mailhog        # runs on http://localhost:8025
```

**Windows / Linux:**
```bash
# Download from https://github.com/mailhog/MailHog/releases
./MailHog
```

All emails will appear at http://localhost:8025

---

## 🗂️ Project Structure

```
livestream/
├── package.json              ← Root (run scripts here)
├── backend/
│   ├── package.json
│   ├── .env                  ← Backend config
│   └── src/
│       ├── index.js          ← Express + Socket.IO server
│       ├── models/
│       │   ├── User.js
│       │   ├── Stream.js
│       │   └── Invitation.js
│       ├── routes/
│       │   ├── auth.js       ← /api/auth/*
│       │   ├── streams.js    ← /api/streams/*
│       │   └── invitations.js ← /api/invitations/*
│       ├── middleware/
│       │   └── auth.js       ← JWT middleware
│       ├── socket/
│       │   └── index.js      ← WebRTC signaling + viewer tracking
│       └── lib/
│           └── email.js      ← Nodemailer email sender
└── frontend/
    ├── package.json
    ├── .env.local            ← Frontend config
    └── src/
        ├── app/
        │   ├── layout.tsx
        │   ├── page.tsx              ← Redirects to /dashboard or /login
        │   ├── login/page.tsx        ← Login
        │   ├── register/page.tsx     ← Register
        │   ├── dashboard/page.tsx    ← Stream list
        │   ├── streams/
        │   │   ├── new/page.tsx      ← Create stream
        │   │   └── [id]/page.tsx     ← Manage stream + Go Live
        │   ├── invite/[token]/page.tsx ← Accept / Refuse
        │   └── watch/[token]/page.tsx  ← Live video player
        └── lib/
            ├── api.ts        ← Axios client
            └── auth.tsx      ← Auth context + hooks
```

---

## 🔌 API Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | /api/auth/register | — | Register |
| POST | /api/auth/login | — | Login |
| GET | /api/streams | JWT | List my streams |
| POST | /api/streams | JWT | Create stream |
| GET | /api/streams/:id | JWT | Get stream |
| POST | /api/streams/:id/start | JWT | Go live |
| POST | /api/streams/:id/end | JWT | End stream |
| GET | /api/streams/:id/viewers | JWT | Live viewer data |
| GET | /api/streams/:id/invitations | JWT | Invitation list |
| POST | /api/invitations | JWT | Send invitations |
| GET | /api/invitations/:token | — | Invite details (public) |
| POST | /api/invitations/:token/accept | — | Accept invite |
| POST | /api/invitations/:token/refuse | — | Refuse invite |
| GET | /api/invitations/:token/watch | — | Validate watch access |

---

## 🔧 WebSocket Events

| Event | Direction | Description |
|-------|-----------|-------------|
| host:join | Client→Server | Host authenticates |
| viewer:join | Client→Server | Viewer joins with watch token |
| viewer:request-stream | Client→Server | Viewer requests WebRTC stream |
| viewers:update | Server→Host | Real-time viewer count + list |
| stream:started | Server→Viewers | Stream went live |
| stream:ended | Server→Viewers | Stream ended |
| webrtc:offer | Relay | Host → Viewer (SDP offer) |
| webrtc:answer | Relay | Viewer → Host (SDP answer) |
| webrtc:ice | Relay | ICE candidate exchange |

---

## ⚠️ Known MVP Limitations

- WebRTC works best on same network or with TURN server
- For internet-wide streaming, add a TURN server (free: https://www.metered.ca/tools/openrelay/)
- Add TURN to both host and viewer RTCPeerConnection `iceServers` array
- No recording support (add in v2)
- No overlays (add in v2)

---

## 🚀 Deploy to Production

**Backend → Railway.app (free tier):**
```bash
# railway.app → New Project → Deploy from GitHub
# Set env vars in Railway dashboard
```

**Frontend → Vercel (free):**
```bash
cd frontend
npx vercel --prod
# Set NEXT_PUBLIC_API_URL and NEXT_PUBLIC_SOCKET_URL in Vercel dashboard
```

**MongoDB → MongoDB Atlas (free 512MB):**
```
https://cloud.mongodb.com → Free Tier M0
Replace MONGODB_URI in backend .env
```
