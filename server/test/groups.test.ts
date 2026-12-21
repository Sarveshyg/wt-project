import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-auth-tests';
const { createApp } = await import('../src/app.js');
const { createToken } = await import('../src/auth.js');

const database = {
  query: async (sql: string, values?: unknown[]) => {
    if (sql.includes('FROM study_groups g') && sql.includes('JOIN study_group_members m')) {
      return [
        [
          {
            id: 81,
            name: 'CS3215 Cohort',
            description: 'Weekly prep',
            inviteCode: 'CS3215AB',
            ownerId: 7,
            shareStats: 1,
            memberCount: 2,
          },
        ],
      ] as [any];
    }
    if (sql.includes('INSERT INTO study_groups')) {
      return [{ insertId: 82 }] as [any];
    }
    if (sql.includes('WHERE invite_code=?')) {
      return [values?.[0] === 'INVALID1' ? [] : [{ id: 81, name: 'CS3215 Cohort', inviteCode: 'CS3215AB', ownerId: 9 }]] as [any];
    }
    if (sql.includes('UPDATE study_group_members SET share_stats=?')) {
      return [{ affectedRows: 1 }] as [any];
    }
    if (sql.includes('SELECT group_id FROM study_group_members WHERE group_id=? AND user_id=?')) {
      return [Number(values?.[0]) === 999 ? [] : [{ group_id: 81 }]] as [any];
    }
    if (sql.includes('FROM study_group_members m') && sql.includes('JOIN users u')) {
      return [
        [
          { userId: 7, name: 'Sarvesh', shareStats: 1, weekMinutes: 180 },
          { userId: 8, name: 'Anway', shareStats: 0, weekMinutes: 240 },
        ],
      ] as [any];
    }
    if (sql.includes('SELECT id, owner_id ownerId FROM study_groups WHERE id=?')) {
      return [[{ id: 81, ownerId: 7 }]] as [any];
    }
    return [{ affectedRows: 1 }] as [any];
  },
};

const token = createToken({ id: 7, role: 'student' });
const server = createApp({ database }).listen(0);
const baseUrl = await new Promise<string>((resolve) =>
  server.once('listening', () => {
    const address = server.address() as AddressInfo;
    resolve(`http://127.0.0.1:${address.port}`);
  }),
);

test('GET, POST /api/groups and /api/groups/join manage study groups', async () => {
  const listRes = await fetch(`${baseUrl}/api/groups`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const list = await listRes.json();
  assert.equal(listRes.status, 200);
  assert.equal(list[0].isOwner, true);

  const createRes = await fetch(`${baseUrl}/api/groups`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ name: 'Algorithms Group' }),
  });
  const created = await createRes.json();
  assert.equal(createRes.status, 201);
  assert.equal(created.inviteCode.length, 8);

  const badJoin = await fetch(`${baseUrl}/api/groups/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ inviteCode: 'INVALID1' }),
  });
  assert.equal(badJoin.status, 404);

  const okJoin = await fetch(`${baseUrl}/api/groups/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ inviteCode: 'CS3215AB' }),
  });
  assert.equal(okJoin.status, 201);
});

test('GET /api/groups/:id/leaderboard respects opt-out privacy', async () => {
  const res = await fetch(`${baseUrl}/api/groups/81/leaderboard`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const rows = await res.json();
  assert.equal(res.status, 200);
  assert.equal(rows[0].weekHours, 3);
  assert.equal(rows[1].shareStats, false);
  assert.equal(rows[1].weekHours, null);
});

test('PATCH /api/groups/:id/privacy and DELETE /api/groups/:id/leave work', async () => {
  const priv = await fetch(`${baseUrl}/api/groups/81/privacy`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ shareStats: false }),
  });
  assert.equal(priv.status, 200);

  const leave = await fetch(`${baseUrl}/api/groups/81/leave`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(leave.status, 204);
});

test.after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});
