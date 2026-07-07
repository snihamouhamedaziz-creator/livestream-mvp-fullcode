const router = require('express').Router();
const { v4: uuidv4 } = require('uuid');
const auth = require('../middleware/auth');
const Stream = require('../models/Stream');
const Invitation = require('../models/Invitation');
const { getIO } = require('../socket');

// GET /api/streams — list host's streams
router.get('/', auth, async (req, res) => {
  try {
    const streams = await Stream.find({ hostId: req.user.id }).sort({ createdAt: -1 });
    res.json(streams);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/streams — create stream
router.post('/', auth, async (req, res) => {
  try {
    const { title, description } = req.body;
    if (!title) return res.status(400).json({ error: 'Title required' });

    const stream = await Stream.create({
      title,
      description: description || '',
      hostId: req.user.id,
      hostName: req.user.name,
      roomId: uuidv4(),
    });
    res.status(201).json(stream);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/streams/:id — get single stream
router.get('/:id', auth, async (req, res) => {
  try {
    const stream = await Stream.findById(req.params.id);
    if (!stream) return res.status(404).json({ error: 'Stream not found' });
    if (stream.hostId.toString() !== req.user.id)
      return res.status(403).json({ error: 'Forbidden' });
    res.json(stream);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/streams/:id/start — go live
router.post('/:id/start', auth, async (req, res) => {
  try {
    const stream = await Stream.findById(req.params.id);
    if (!stream) return res.status(404).json({ error: 'Stream not found' });
    if (stream.hostId.toString() !== req.user.id)
      return res.status(403).json({ error: 'Forbidden' });

    stream.status = 'live';
    stream.startedAt = new Date();
    await stream.save();

    // Notify accepted invitees via socket
    getIO().to(`stream:${stream._id}`).emit('stream:started', { streamId: stream._id });

    res.json(stream);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/streams/:id/end — end stream
router.post('/:id/end', auth, async (req, res) => {
  try {
    const stream = await Stream.findById(req.params.id);
    if (!stream) return res.status(404).json({ error: 'Stream not found' });
    if (stream.hostId.toString() !== req.user.id)
      return res.status(403).json({ error: 'Forbidden' });

    stream.status = 'ended';
    stream.endedAt = new Date();
    await stream.save();

    getIO().to(`stream:${stream._id}`).emit('stream:ended', { streamId: stream._id });

    res.json(stream);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/streams/:id/viewers — real-time viewer list
router.get('/:id/viewers', auth, async (req, res) => {
  try {
    const stream = await Stream.findById(req.params.id);
    if (!stream) return res.status(404).json({ error: 'Stream not found' });
    if (stream.hostId.toString() !== req.user.id)
      return res.status(403).json({ error: 'Forbidden' });

    const accepted = await Invitation.find({
      streamId: req.params.id,
      status: 'accepted',
    });

    // Merge with live socket presence
    const io = getIO();
    const room = io.sockets.adapter.rooms.get(`stream:${stream._id}`);
    const onlineCount = room ? room.size : 0;

    res.json({
      totalAccepted: accepted.length,
      currentlyWatching: onlineCount,
      viewers: accepted.map((inv) => ({
        id: inv._id,
        email: inv.email,
        name: inv.name,
        respondedAt: inv.respondedAt,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/streams/:id/invitations — invitation stats
router.get('/:id/invitations', auth, async (req, res) => {
  try {
    const stream = await Stream.findById(req.params.id);
    if (!stream) return res.status(404).json({ error: 'Stream not found' });
    if (stream.hostId.toString() !== req.user.id)
      return res.status(403).json({ error: 'Forbidden' });

    const invitations = await Invitation.find({ streamId: req.params.id }).sort({ createdAt: -1 });
    res.json(invitations);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
