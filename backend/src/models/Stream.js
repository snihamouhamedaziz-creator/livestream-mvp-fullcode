const mongoose = require('mongoose');

const streamSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  hostId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  hostName: { type: String, required: true },
  status: {
    type: String,
    enum: ['scheduled', 'live', 'ended'],
    default: 'scheduled',
  },
  // WebRTC signaling room identifier
  roomId: { type: String, unique: true, required: true },
  startedAt: { type: Date },
  endedAt: { type: Date },
  viewerCount: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Stream', streamSchema);
