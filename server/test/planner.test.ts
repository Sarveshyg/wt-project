import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-auth-tests';
const { createApp } = await import('../src/app.js');
const { createToken } = await import('../src/auth.js');

const database = {
  query: async (sql: string, values?: unknown[]) => {
    if (sql.includes('UPDATE users SET daily_goal_minutes=?')) {
      return [{ affectedRows: 1 }] as [any];
    }
    if (sql.includes('FROM study_plans sp') && sql.includes('WHERE sp.user_id=?')) {
      return [
        [
          {
            id: 31,
            user_id: 7,
            subject_id: 1,
            topic_id: null,
            planned_date: '2026-12-10',
            planned_minutes: 60,
            status: 'planned',
            notes: 'Review SQL joins',
            subject: 'Database Systems',
            subjectColor: '#059669',
            topic: null,
          },
        ],
      ] as [any];
    }
    if (sql.includes('GROUP BY studied_on')) {
      return [[{ dateKey: '2026-12-10', minutes: 45 }]] as [any];
    }
    if (sql.includes('SELECT id FROM subjects WHERE id=? AND user_id=?')) {
      return [Number(values?.[0]) === 999 ? [] : [{ id: Number(values?.[0]) }]] as [any];
    }
    if (sql.includes('INSERT INTO study_plans')) {
      return [{ insertId: 32 }] as [any];
    }
    if (sql.includes('UPDATE study_plans SET')) {
      return [{ affectedRows: values?.[1] === '999' ? 0 : 1 }] as [any];
    }
    if (sql.includes('DELETE FROM study_plans WHERE id=? AND user_id=?')) {
      return [{ affectedRows: values?.[0] === '999' ? 0 : 1 }] as [any];
    }
    if (sql.includes('WHERE sp.id=?')) {
      return [[{ id: 32, subject_id: 1, planned_minutes: 60, status: 'completed' }]] as [any];
    }
    return [[]] as [any];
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

test('PATCH /api/auth/goal validates range and updates dailyGoalMinutes', async () => {
  const bad = await fetch(`${baseUrl}/api/auth/goal`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ dailyGoalMinutes: 5 }),
  });
  assert.equal(bad.status, 400);

  const ok = await fetch(`${baseUrl}/api/auth/goal`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ dailyGoalMinutes: 120 }),
  });
  const body = await ok.json();
  assert.equal(ok.status, 200);
  assert.equal(body.dailyGoalMinutes, 120);
});

test('GET /api/planner returns weekly blocks and actual minutes by date', async () => {
  const res = await fetch(`${baseUrl}/api/planner?weekStart=2026-12-07`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.weekStart, '2026-12-07');
  assert.equal(body.weekEnd, '2026-12-13');
  assert.equal(body.items.length, 1);
  assert.equal(body.actualByDate['2026-12-10'], 45);
});

test('POST, PATCH, and DELETE /api/planner manage study blocks', async () => {
  const invalid = await fetch(`${baseUrl}/api/planner`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ subjectId: 1, plannedDate: '2026-12-10', plannedMinutes: 2 }),
  });
  assert.equal(invalid.status, 400);

  const created = await fetch(`${baseUrl}/api/planner`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ subjectId: 1, plannedDate: '2026-12-10', plannedMinutes: 60 }),
  });
  assert.equal(created.status, 201);

  const badStatus = await fetch(`${baseUrl}/api/planner/32`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ status: 'unknown' }),
  });
  assert.equal(badStatus.status, 400);

  const patched = await fetch(`${baseUrl}/api/planner/32`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ status: 'completed' }),
  });
  assert.equal(patched.status, 200);

  const deleted = await fetch(`${baseUrl}/api/planner/32`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(deleted.status, 204);
});

test.after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});
