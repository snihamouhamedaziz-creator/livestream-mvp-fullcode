require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const mongoose = require('mongoose');
const { initSocket } = require('./socket/index');

const authRoutes = require('./routes/auth');
const streamRoutes = require('./routes/streams');
const inviteRoutes = require('./routes/invitations');

const app = express();
const server = http.createServer(app);

// ── Middleware ────────────────────────────────────────────────
app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));
app.use(express.json());

// ── Routes ────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/streams', streamRoutes);
app.use('/api/invitations', inviteRoutes);

app.get('/health', (_, res) => res.json({ ok: true }));

// ── Socket.IO ─────────────────────────────────────────────────
initSocket(server);

// ── MongoDB ───────────────────────────────────────────────────
mongoose
  .connect(process.env.MONGODB_URI)
  .then(() => {
    console.log('✅ MongoDB connected');
    server.listen(process.env.PORT, () => {
      console.log(`🚀 Server running on http://localhost:${process.env.PORT}`);
    });
  })
  .catch((err) => {
    console.error('MongoDB connection error:', err);
    process.exit(1);
  });
