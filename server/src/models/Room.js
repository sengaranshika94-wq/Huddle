import mongoose from 'mongoose';

const roomSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 64,
      // DMs need a longer name (`dm:` + two ids); normal rooms keep the old limit
      validate: {
        validator(value) {
          return this.type === 'dm' || !value || value.length <= 30;
        },
        message: 'Room name must be at most 30 characters',
      },
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    isPrivate: { type: Boolean, default: false },
    // 'dm' rooms are direct messages between exactly two users. Existing rooms
    // have no type field and are treated as 'room' everywhere.
    type: { type: String, enum: ['room', 'dm'], default: 'room' },
    // Only set for DMs: the two user ids, sorted ascending and joined with "_"
    pairKey: { type: String },
  },
  { timestamps: true }
);

// Only DMs carry a pairKey; sparse means normal rooms are not indexed here.
roomSchema.index({ pairKey: 1 }, { unique: true, sparse: true });

// There is no members array: Membership documents are the single source of
// truth for access and for "my rooms" queries. `createdBy` is display data
// only and must never be used to decide access.
export default mongoose.model('Room', roomSchema);
