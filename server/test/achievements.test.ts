import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { computeAchievements } from '../src/achievements.js';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-auth-tests';
const { createApp } = await import('../src/app.js');
const { createToken } = await import('../src/auth.js');

const database = {
  query: async (sql: string) => {
    if (sql.includes('deepFocusSessionsCount')) {
      return [[{ totalMinutes: 650, totalSessions: 12, deepFocusSessionsCount: 4 }]] as [any];
    }
    if (sql.includes('masteredTopicsCount')) {
      return [[{ masteredTopicsCount: 2 }]] as [any];
    }
    if (sql.includes('FROM subjects s LEFT JOIN study_sessions')) {
      return [[{ subjectId: 1, subject: 'Web Tech', color: '#2563eb', targetHours: 20, minutes: 60, studiedOn: '2026-12-10' }]] as [any];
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

test('computeAchievements calculates XP, level, and badge unlocks accurately', () => {
  const report = computeAchievements({
    totalMinutes: 650,
    totalSessions: 12,
    activeStreakDays: 7,
    masteredTopicsCount: 2,
    deepFocusSessionsCount: 4,
  });

  // 650*2 + 12*15 + 2*50 = 1300 + 180 + 100 = 1580 XP -> Level 7
  assert.equal(report.xp, 1580);
  assert.equal(report.level, 7);
  assert.equal(report.badges.find((b) => b.id === 'first-session')?.unlocked, true);
  assert.equal(report.badges.find((b) => b.id === 'ten-hours')?.unlocked, true);
  assert.equal(report.badges.find((b) => b.id === 'fifty-hours')?.unlocked, false);
  assert.equal(report.badges.find((b) => b.id === 'week-streak')?.unlocked, true);
  assert.equal(report.badges.find((b) => b.id === 'topic-master')?.unlocked, true);
  assert.equal(report.badges.find((b) => b.id === 'deep-focus')?.unlocked, true);
});

test('GET /api/achievements returns XP and badges for authenticated user', async () => {
  const res = await fetch(`${baseUrl}/api/achievements`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.xp, 1580);
  assert.equal(body.badges.length, 6);
});

test('POST /api/sessions rejects invalid focusRating values', async () => {
  const res = await fetch(`${baseUrl}/api/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ subjectId: 1, minutes: 30, studiedOn: '2026-12-10', focusRating: 6 }),
  });
  assert.equal(res.status, 400);
});

test.after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});
