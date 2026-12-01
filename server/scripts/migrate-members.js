// One-off, idempotent migration for the Membership collection.
//
//   1. every (room, user) pair still listed in Room.members gets a Membership
//   2. every room's createdBy user gets a Membership with role 'owner'
//      (an existing Membership is promoted; lastReadMessage is never touched)
//
// Safe to run any number of times. It never deletes anything and never
// overwrites a read pointer. Run from the server directory:
//
//   node scripts/migrate-members.js
import 'dotenv/config';
import mongoose from 'mongoose';
import Room from '../src/models/Room.js';
import Membership, { syncMembershipsFromRooms } from '../src/models/Membership.js';

const startedAt = Date.now();

const roomIds = async () => (await Room.find().select('_id')).map((r) => r._id);

// Count rooms whose creator has no 'owner' membership row
async function roomsWithoutOwner(ids) {
  const owners = await Membership.find({ room: { $in: ids }, role: 'owner' }).select('room user');
  const ownerPairs = new Set(owners.map((m) => `${m.room}:${m.user}`));
  const rooms = await Room.find({ _id: { $in: ids } }).select('createdBy');
  return rooms.filter((r) => r.createdBy && !ownerPairs.has(`${r._id}:${r.createdBy}`)).length;
}

try {
  await mongoose.connect(process.env.MONGO_URI);

  // ---- before -------------------------------------------------------------
  const ids = await roomIds();
  const beforeMemberships = await Membership.find({ room: { $in: ids } }).select(
    'room user role lastReadMessage'
  );
  const readPointersBefore = new Map(
    beforeMemberships.map((m) => [String(m._id), String(m.lastReadMessage ?? '')])
  );
  const membershipsBefore = beforeMemberships.length;
  const ownersBefore = beforeMemberships.filter((m) => m.role === 'owner').length;
  const withoutOwnerBefore = await roomsWithoutOwner(ids);

  // Legacy (room, user) pairs this migration is responsible for
  const rooms = await Room.find().select('members createdBy');
  const knownPairs = new Set(beforeMemberships.map((m) => `${m.room}:${m.user}`));
  let legacyPairs = 0;
  let legacyMissingBefore = 0;
  for (const room of rooms) {
    const userIds = new Set((room.members || []).map((m) => String(m)));
    if (room.createdBy) userIds.add(String(room.createdBy));
    for (const userId of userIds) {
      legacyPairs += 1;
      if (!knownPairs.has(`${room._id}:${userId}`)) legacyMissingBefore += 1;
    }
  }

  // ---- migrate ------------------------------------------------------------
  const result = await syncMembershipsFromRooms();

  // Documents created before `role` existed: make the field explicit so it can
  // be queried. Owners were already promoted above, so they are not affected.
  const normalized = await Membership.updateMany(
    { role: { $exists: false } },
    { $set: { role: 'member' } }
  );

  // ---- after --------------------------------------------------------------
  const afterMemberships = await Membership.find({ room: { $in: ids } }).select(
    'room user role lastReadMessage'
  );
  const afterPairs = new Set(afterMemberships.map((m) => `${m.room}:${m.user}`));
  let legacyMissingAfter = 0;
  for (const room of rooms) {
    const userIds = new Set((room.members || []).map((m) => String(m)));
    if (room.createdBy) userIds.add(String(room.createdBy));
    for (const userId of userIds) {
      if (!afterPairs.has(`${room._id}:${userId}`)) legacyMissingAfter += 1;
    }
  }
  const ownersAfter = afterMemberships.filter((m) => m.role === 'owner').length;
  const withoutOwnerAfter = await roomsWithoutOwner(ids);

  // Read pointers must be byte-for-byte what they were before this script ran
  let readPointersChanged = 0;
  for (const m of afterMemberships) {
    const before = readPointersBefore.get(String(m._id));
    if (before === undefined) continue; // newly created membership: no history
    if (before !== String(m.lastReadMessage ?? '')) readPointersChanged += 1;
  }

  console.log('Migration report');
  console.log(`  rooms scanned ............................. ${rooms.length}`);
  console.log(`  legacy (room, user) pairs ................. ${legacyPairs}`);
  console.log(`  memberships before ........................ ${membershipsBefore} (owners ${ownersBefore})`);
  console.log(`  memberships created ....................... ${result.created}`);
  console.log(`  existing memberships promoted to owner .... ${result.promoted}`);
  console.log(`  memberships with missing role set .......... ${normalized.modifiedCount}`);
  console.log(`  memberships after ......................... ${afterMemberships.length} (owners ${ownersAfter})`);
  console.log(`  legacy pairs with no membership before .... ${legacyMissingBefore}`);
  console.log(`  legacy pairs with no membership after ..... ${legacyMissingAfter}`);
  console.log(`  rooms whose creator is not owner before ... ${withoutOwnerBefore}`);
  console.log(`  rooms whose creator is not owner after .... ${withoutOwnerAfter}`);
  console.log(`  lastReadMessage values changed ............ ${readPointersChanged}`);
  console.log(`  duration .................................. ${Date.now() - startedAt}ms`);

  const ok = legacyMissingAfter === 0 && withoutOwnerAfter === 0 && readPointersChanged === 0;
  console.log(ok ? '\nMigration OK' : '\nMigration INCOMPLETE, see counts above');
  await mongoose.disconnect();
  process.exit(ok ? 0 : 1);
} catch (err) {
  console.error('Migration failed:', err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
}
