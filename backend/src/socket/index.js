const { Server } = require('socket.io');
const Invitation = require('../models/Invitation');
const Stream = require('../models/Stream');

let io;

const initSocket = (server) => {
  io = new Server(server, {
    cors: { origin: process.env.CLIENT_URL, credentials: true },
  });

  // Map: roomId → Set of socket IDs currently watching
  const watcherSockets = new Map(); // streamId → Map<socketId, { email, name }>

  io.on('connection', (socket) => {
    console.log(`🔌 Socket connected: ${socket.id}`);

    // ── HOST: join host room to receive viewer events ─────────────
    socket.on('host:join', async ({ streamId, hostToken }) => {
      // Simple validation: decode JWT manually
      try {
        const jwt = require('jsonwebtoken');
        const payload = jwt.verify(hostToken, process.env.JWT_SECRET);
        const stream = await Stream.findById(streamId);
        if (!stream || stream.hostId.toString() !== payload.id) {
          socket.emit('error', { message: 'Unauthorized' });
          return;
        }
        socket.join(`host:${streamId}`);
        socket.data.role = 'host';
        socket.data.streamId = streamId;
        console.log(`👑 Host joined stream ${streamId}`);
      } catch {
        socket.emit('error', { message: 'Invalid token' });
      }
    });

    // ── VIEWER: join stream room after accepting invite ────────────
    socket.on('viewer:join', async ({ watchToken }) => {
      try {
        const invitation = await Invitation.findOne({ token: watchToken });
        if (!invitation || invitation.status !== 'accepted') {
          socket.emit('error', { message: 'Access denied' });
          return;
        }

        const streamId = invitation.streamId.toString();
        socket.join(`stream:${streamId}`);
        socket.data.role = 'viewer';
        socket.data.streamId = streamId;
        socket.data.email = invitation.email;
        socket.data.name = invitation.name || invitation.email;

        // Track watcher
        if (!watcherSockets.has(streamId)) watcherSockets.set(streamId, new Map());
        watcherSockets.get(streamId).set(socket.id, {
          email: invitation.email,
          name: invitation.name || invitation.email,
        });

        // Update viewer count in DB
        const count = watcherSockets.get(streamId).size;
        await Stream.findByIdAndUpdate(streamId, { viewerCount: count });

        // Notify host
        io.to(`host:${streamId}`).emit('viewers:update', {
          count,
          viewers: Array.from(watcherSockets.get(streamId).values()),
          event: 'joined',
          who: { email: invitation.email, name: invitation.name },
        });

        socket.emit('viewer:joined', { streamId, count });
        console.log(`👁 Viewer ${invitation.email} joined stream ${streamId}`);
      } catch (err) {
        socket.emit('error', { message: err.message });
      }
    });

    // ── WebRTC Signaling ──────────────────────────────────────────
    // Host → Server → Viewers (offer)
    socket.on('webrtc:offer', ({ streamId, offer }) => {
      socket.to(`stream:${streamId}`).emit('webrtc:offer', { offer });
    });

    // Viewer → Server → Host (answer)
    socket.on('webrtc:answer', ({ streamId, answer, viewerSocketId }) => {
      io.to(viewerSocketId).emit('webrtc:answer', { answer });
    });

    // ICE candidates relay
    socket.on('webrtc:ice', ({ streamId, candidate, targetId }) => {
      if (targetId) {
        io.to(targetId).emit('webrtc:ice', { candidate, fromId: socket.id });
      } else {
        // Viewer → Host: send to host room
        socket.to(`stream:${streamId}`).emit('webrtc:ice', {
          candidate,
          fromId: socket.id,
        });
      }
    });

    // Viewer requests stream (sends their socket ID to host for WebRTC)
    socket.on('viewer:request-stream', ({ streamId }) => {
      socket.to(`host:${streamId}`).emit('viewer:new', { viewerSocketId: socket.id });
    });

    // ── Disconnect ────────────────────────────────────────────────
    socket.on('disconnect', async () => {
      const { role, streamId, email, name } = socket.data;
      if (role === 'viewer' && streamId) {
        const watchers = watcherSockets.get(streamId);
        if (watchers) {
          watchers.delete(socket.id);
          const count = watchers.size;
          await Stream.findByIdAndUpdate(streamId, { viewerCount: count });
          io.to(`host:${streamId}`).emit('viewers:update', {
            count,
            viewers: Array.from(watchers.values()),
            event: 'left',
            who: { email, name },
          });
        }
      }
      console.log(`🔌 Socket disconnected: ${socket.id} (${role || 'unknown'})`);
    });
  });

  return io;
};

const getIO = () => {
  if (!io) throw new Error('Socket.IO not initialized');
  return io;
};

module.exports = { initSocket, getIO };
