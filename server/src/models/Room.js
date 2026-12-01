import mongoose from 'mongoose';

const roomSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 30 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    isPrivate: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// There is no members array: Membership documents are the single source of
// truth for access and for "my rooms" queries. `createdBy` is display data
// only and must never be used to decide access.
export default mongoose.model('Room', roomSchema);
