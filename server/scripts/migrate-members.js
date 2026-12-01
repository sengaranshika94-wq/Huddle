// Idempotent repair for the Membership collection: every room's creator must
// hold a Membership with role 'owner'.
//
// Access is decided solely by the existence of a Membership for (room, user),
// so this script only creates a missing creator membership or flips that row's
// role to 'owner'. It never deletes anything and never touches
// lastReadMessage. Run from the server directory:
//
//   node scripts/migrate-members.js
import 'dotenv/config';
import mongoose from 'mongoose';
import Room from '../src/models/Room.js';
import Membership from '../src/models/Membership.js';

const startedAt = Date.now();

try {
  await mongoose.connect(process.env.MONGO_URI);

  const rooms = await Room.find().select('createdBy');
  const before = await Membership.find().select('lastReadMessage');
  const readBefore = new Map(before.map((m) => [String(m._id), String(m.lastReadMessage ?? '')]));

  const inserts = [];
  const promotions = [];
  for (const room of rooms) {
    if (!room.createdBy) continue;
    inserts.push({
      updateOne: {
        filter: { room: room._id, user: room.createdBy },
        update: { $setOnInsert: { joinedAt: new Date(), role: 'owner' } },
        upsert: true,
      },
    });
    // Existing row: promote without disturbing the read pointer
    promotions.push({
      updateOne: {
        filter: { room: room._id, user: room.createdBy, role: { $ne: 'owner' } },
        update: { $set: { role: 'owner' } },
      },
    });
  }

  const created = inserts.length
    ? (await Membership.bulkWrite(inserts, { ordered: false })).upsertedCount || 0
    : 0;
  const promoted = promotions.length
    ? (await Membership.bulkWrite(promotions, { ordered: false })).modifiedCount || 0
    : 0;
  // Rows created before `role` existed: make the field explicit ('member'
  // cannot overwrite an owner, because creators were promoted just above).
  const normalized = await Membership.updateMany(
    { role: { $exists: false } },
    { $set: { role: 'member' } }
  );

  const after = await Membership.find();
  const owners = new Set(
    after.filter((m) => m.role === 'owner').map((m) => `${m.room}:${m.user}`)
  );
  const missingOwners = rooms.filter(
    (r) => r.createdBy && !owners.has(`${r._id}:${r.createdBy}`)
  );
  let readChanged = 0;
  for (const m of after) {
    const prior = readBefore.get(String(m._id));
    if (prior === undefined) continue; // created by this run: no history
    if (prior !== String(m.lastReadMessage ?? '')) readChanged += 1;
  }
  const invalidRoles = await Membership.countDocuments({ role: { $nin: ['owner', 'member'] } });

  console.log('Membership repair report');
  console.log(`  rooms scanned ............................. ${rooms.length}`);
  console.log(`  creator memberships created ............... ${created}`);
  console.log(`  existing creator memberships promoted ..... ${promoted}`);
  console.log(`  memberships with missing role set .......... ${normalized.modifiedCount}`);
  console.log(`  total memberships ......................... ${after.length} (owners ${owners.size})`);
  console.log(`  rooms whose creator is not owner .......... ${missingOwners.length}`);
  console.log(`  membership with invalid role .............. ${invalidRoles}`);
  console.log(`  lastReadMessage values changed ............ ${readChanged}`);
  console.log(`  duration .................................. ${Date.now() - startedAt}ms`);

  const ok = missingOwners.length === 0 && readChanged === 0 && invalidRoles === 0;
  console.log(ok ? '\nRepair OK' : '\nRepair INCOMPLETE, see counts above');
  await mongoose.disconnect();
  process.exit(ok ? 0 : 1);
} catch (err) {
  console.error('Repair failed:', err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
}
