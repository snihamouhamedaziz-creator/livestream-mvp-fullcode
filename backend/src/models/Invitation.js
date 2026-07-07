const mongoose = require('mongoose');

const invitationSchema = new mongoose.Schema({
  streamId: { type: mongoose.Schema.Types.ObjectId, ref: 'Stream', required: true },
  email: { type: String, required: true, lowercase: true },
  name: { type: String, default: '' },
  token: { type: String, required: true, unique: true },
  status: {
    type: String,
    enum: ['pending', 'accepted', 'refused', 'expired'],
    default: 'pending',
  },
  expiresAt: {
    type: Date,
    default: () => new Date(Date.now() + 48 * 60 * 60 * 1000), // 48h
  },
  respondedAt: { type: Date },
  createdAt: { type: Date, default: Date.now },
});

// Compound index: one invite per email per stream
invitationSchema.index({ streamId: 1, email: 1 }, { unique: true });
invitationSchema.index({ token: 1 });

module.exports = mongoose.model('Invitation', invitationSchema);
