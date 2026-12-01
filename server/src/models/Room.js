import mongoose from 'mongoose';

const roomSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 30 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    isPrivate: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Fast "my rooms" lookups
roomSchema.index({ members: 1 });

// `createdBy` is display data only: it must never be used to decide access.
// Membership documents are the single source of truth for that.
export default mongoose.model('Room', roomSchema);
