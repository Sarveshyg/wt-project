import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { computeWeeklyQuests } from '../src/quests.js';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-auth-tests';
const { createApp } = await import('../src/app.js');
const { createToken } = await import('../src/auth.js');

const database = {
  query: async (sql: string) => {
    if (sql.includes('COUNT(*) weekSessions')) {
      return [[{ weekSessions: 5, weekMinutes: 320, distinctSubjects: 3 }]] as [any];
    }
    if (sql.includes('COUNT(*) reviewedCards')) {
      return [[{ reviewedCards: 12 }]] as [any];
    }
    if (sql.includes('SELECT id, name FROM subjects WHERE user_id=?')) {
      return [[{ id: 1, name: 'Web Technology' }]] as [any];
    }
    if (sql.includes('INSERT INTO subjects')) {
      return [{ insertId: 2 }] as [any];
    }
    if (sql.includes('INSERT INTO study_sessions')) {
      return [{ insertId: 90 }] as [any];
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

test('computeWeeklyQuests evaluates completion and bonus XP', () => {
  const report = computeWeeklyQuests({
    weekSessions: 5,
    weekMinutes: 320,
    distinctSubjects: 3,
    reviewedCards: 12,
  });
  assert.equal(report.bonusXp, 300);
  assert.equal(report.quests.every((q) => q.completed), true);
});

test('GET /api/quests returns weekly quests and bonus XP', async () => {
  const res = await fetch(`${baseUrl}/api/quests`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.bonusXp, 300);
  assert.equal(body.quests.length, 4);
});

test('POST /api/sessions/import imports valid CSV rows and skips invalid ones', async () => {
  const res = await fetch(`${baseUrl}/api/sessions/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      rows: [
        { subjectName: 'Web Technology', minutes: 45, studiedOn: '2026-12-10', notes: 'React' },
        { subjectName: 'Algorithms', minutes: 30, studiedOn: '2026-12-09' },
        { subjectName: '', minutes: 20, studiedOn: '2026-12-09' },
        { subjectName: 'Web Technology', minutes: 0, studiedOn: '2026-12-09' },
      ],
    }),
  });
  const body = await res.json();
  assert.equal(res.status, 201);
  assert.equal(body.imported, 2);
  assert.equal(body.skipped, 2);
});

test.after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});
