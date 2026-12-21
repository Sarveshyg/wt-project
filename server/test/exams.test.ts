import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-auth-tests';
const { createApp } = await import('../src/app.js');
const { createToken } = await import('../src/auth.js');

const database = {
  query: async (sql: string, values?: unknown[]) => {
    if (sql.includes('FROM exams e') && sql.includes('JOIN subjects s')) {
      return [
        [
          {
            id: 51,
            subjectId: 1,
            title: 'Midterm Exam',
            examDate: '2026-12-20',
            weightPercent: 40,
            targetScore: 85,
            subject: 'Web Technology',
            subjectColor: '#2563eb',
            targetHours: 20,
            avgMastery: 75,
            loggedMinutes: 600, // 10h / 20h = 50%
            totalMilestones: 4,
            doneMilestones: 2, // 50%
          },
        ],
      ] as [any];
    }
    if (sql.includes('SELECT id FROM subjects WHERE id=? AND user_id=?')) {
      return [Number(values?.[0]) === 999 ? [] : [{ id: Number(values?.[0]) }]] as [any];
    }
    if (sql.includes('INSERT INTO exams')) {
      return [{ insertId: 52 }] as [any];
    }
    if (sql.includes('SELECT id, subject_id') && sql.includes('FROM exams WHERE id=?')) {
      return [[{ id: 52, subjectId: 1, title: 'Final Exam', examDate: '2026-12-28', weightPercent: 60, targetScore: 90 }]] as [any];
    }
    if (sql.includes('DELETE FROM exams WHERE id=? AND user_id=?')) {
      return [{ affectedRows: values?.[0] === '999' ? 0 : 1 }] as [any];
    }
    if (sql.includes('UPDATE subjects SET is_archived=?')) {
      return [{ affectedRows: 1 }] as [any];
    }
    if (sql.includes('SELECT id, name, color, target_hours targetHours, is_archived isArchived')) {
      return [[{ id: 1, name: 'Web Technology', color: '#2563eb', targetHours: 20, isArchived: 1 }]] as [any];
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

test('GET /api/exams computes readiness score from mastery, hours, and milestones', async () => {
  const res = await fetch(`${baseUrl}/api/exams`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.length, 1);
  // 75*0.4 + 50*0.3 + 50*0.3 = 30 + 15 + 15 = 60
  assert.equal(body[0].readiness, 60);
});

test('POST and DELETE /api/exams validate inputs and ownership', async () => {
  const bad = await fetch(`${baseUrl}/api/exams`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ subjectId: 1, title: '', examDate: '2026-12-28' }),
  });
  assert.equal(bad.status, 400);

  const ok = await fetch(`${baseUrl}/api/exams`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ subjectId: 1, title: 'Final Exam', examDate: '2026-12-28', weightPercent: 60, targetScore: 90 }),
  });
  assert.equal(ok.status, 201);

  const delMissing = await fetch(`${baseUrl}/api/exams/999`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(delMissing.status, 404);

  const delOk = await fetch(`${baseUrl}/api/exams/52`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(delOk.status, 204);
});

test('PATCH /api/subjects/:id supports archiving subjects', async () => {
  const res = await fetch(`${baseUrl}/api/subjects/1`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ archived: true }),
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.isArchived, 1);
});

test.after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});
