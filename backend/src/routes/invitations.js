const router = require('express').Router();
const { v4: uuidv4 } = require('uuid');
const auth = require('../middleware/auth');
const Invitation = require('../models/Invitation');
const Stream = require('../models/Stream');
const { sendInviteEmail } = require('../lib/email');

// POST /api/invitations — send invitations (bulk)
router.post('/', auth, async (req, res) => {
  try {
    const { streamId, invitees } = req.body;
    // invitees: [{ email, name }]
    if (!streamId || !Array.isArray(invitees) || invitees.length === 0)
      return res.status(400).json({ error: 'streamId and invitees[] required' });

    const stream = await Stream.findById(streamId);
    if (!stream) return res.status(404).json({ error: 'Stream not found' });
    if (stream.hostId.toString() !== req.user.id)
      return res.status(403).json({ error: 'Forbidden' });

    const results = { sent: [], failed: [] };

    for (const invitee of invitees) {
      const { email, name = '' } = invitee;
      if (!email) { results.failed.push({ email, reason: 'Missing email' }); continue; }

      try {
        const token = uuidv4();
        // upsert: if invite already exists, update token
        const invitation = await Invitation.findOneAndUpdate(
          { streamId, email },
          { token, status: 'pending', name, expiresAt: new Date(Date.now() + 48 * 3600 * 1000) },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        );

        const inviteUrl = `${process.env.CLIENT_URL}/invite/${token}`;
        await sendInviteEmail({ to: email, name, stream, inviteUrl });
        results.sent.push({ email, inviteUrl });
      } catch (err) {
        results.failed.push({ email, reason: err.message });
      }
    }

    res.status(201).json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/invitations/:token — get invite details (public, no auth)
router.get('/:token', async (req, res) => {
  try {
    const invitation = await Invitation.findOne({ token: req.params.token }).populate(
      'streamId',
      'title description status hostName startedAt'
    );

    if (!invitation) return res.status(404).json({ error: 'Invitation not found' });

    if (new Date() > invitation.expiresAt && invitation.status === 'pending') {
      invitation.status = 'expired';
      await invitation.save();
    }

    res.json({
      id: invitation._id,
      email: invitation.email,
      name: invitation.name,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
      stream: invitation.streamId,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/invitations/:token/accept
router.post('/:token/accept', async (req, res) => {
  try {
    const invitation = await Invitation.findOne({ token: req.params.token });
    if (!invitation) return res.status(404).json({ error: 'Invitation not found' });
    if (invitation.status === 'expired' || new Date() > invitation.expiresAt)
      return res.status(410).json({ error: 'Invitation expired' });
    if (invitation.status === 'accepted')
      return res.json({ message: 'Already accepted', token: req.params.token, streamId: invitation.streamId });

    invitation.status = 'accepted';
    invitation.respondedAt = new Date();
    await invitation.save();

    const stream = await Stream.findById(invitation.streamId).select('title status roomId hostName');

    res.json({
      message: 'Invitation accepted',
      watchToken: req.params.token, // reuse invite token as watch token for simplicity
      stream,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/invitations/:token/refuse
router.post('/:token/refuse', async (req, res) => {
  try {
    const invitation = await Invitation.findOne({ token: req.params.token });
    if (!invitation) return res.status(404).json({ error: 'Invitation not found' });
    if (invitation.status === 'expired' || new Date() > invitation.expiresAt)
      return res.status(410).json({ error: 'Invitation expired' });

    invitation.status = 'refused';
    invitation.respondedAt = new Date();
    await invitation.save();

    res.json({ message: 'Invitation refused' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/invitations/:token/watch — validate watch access
router.get('/:token/watch', async (req, res) => {
  try {
    const invitation = await Invitation.findOne({ token: req.params.token }).populate(
      'streamId',
      'title status roomId hostName startedAt'
    );
    if (!invitation) return res.status(404).json({ error: 'Not found' });
    if (invitation.status !== 'accepted')
      return res.status(403).json({ error: 'Access denied. You must accept the invitation first.' });

    res.json({
      invitation: { id: invitation._id, email: invitation.email, name: invitation.name },
      stream: invitation.streamId,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
