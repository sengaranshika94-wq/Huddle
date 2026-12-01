import mongoose from 'mongoose';

const inviteSchema = new mongoose.Schema(
  {
    room: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
    invitedUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'declined'],
      default: 'pending',
      required: true,
    },
  },
  { timestamps: true }
);

// Only one *pending* invite may exist per (room, invitedUser). Accepted/declined
// rows are kept as history and do not block a later re-invite.
inviteSchema.index(
  { room: 1, invitedUser: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' } }
);

// Fast "my pending invites" lookups
inviteSchema.index({ invitedUser: 1, status: 1 });

export default mongoose.model('Invite', inviteSchema);
