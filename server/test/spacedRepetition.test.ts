import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { computeSm2 } from '../src/spacedRepetition.js';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-auth-tests';
const { createApp } = await import('../src/app.js');
const { createToken } = await import('../src/auth.js');

const database = {
  query: async (sql: string, values?: unknown[]) => {
    if (sql.includes('FROM flashcards f') && sql.includes('next_review_at')) {
      return [
        [
          {
            id: 71,
            topicId: 1,
            question: 'What is ACID?',
            answer: 'Atomicity, Consistency, Isolation, Durability.',
            confidence: 0,
            intervalDays: 0,
            repetitions: 0,
            topic: 'Transactions',
            subject: 'Database Systems',
            subjectColor: '#059669',
          },
        ],
      ] as [any];
    }
    if (sql.includes('SELECT id, interval_days intervalDays')) {
      return [Number(values?.[0]) === 999 ? [] : [{ id: 71, intervalDays: 6, easeFactor: 2.5, repetitions: 2 }]] as [any];
    }
    if (sql.includes('UPDATE flashcards SET interval_days=?')) {
      return [{ affectedRows: 1 }] as [any];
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

test('computeSm2 schedules intervals and resets repetitions on "again"', () => {
  const now = new Date('2026-12-10T00:00:00Z');
  const firstGood = computeSm2({ intervalDays: 0, easeFactor: 2.5, repetitions: 0 }, 'good', now);
  assert.equal(firstGood.intervalDays, 1);
  assert.equal(firstGood.repetitions, 1);

  const secondGood = computeSm2(firstGood, 'good', now);
  assert.equal(secondGood.intervalDays, 6);
  assert.equal(secondGood.repetitions, 2);

  const lapsed = computeSm2(secondGood, 'again', now);
  assert.equal(lapsed.intervalDays, 1);
  assert.equal(lapsed.repetitions, 0);
  assert.equal(lapsed.confidence, 15);
});

test('GET /api/flashcards/due and POST /api/flashcards/:id/rate schedule reviews', async () => {
  const dueRes = await fetch(`${baseUrl}/api/flashcards/due`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const due = await dueRes.json();
  assert.equal(dueRes.status, 200);
  assert.equal(due.length, 1);

  const badRate = await fetch(`${baseUrl}/api/flashcards/71/rate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ rating: 'invalid' }),
  });
  assert.equal(badRate.status, 400);

  const okRate = await fetch(`${baseUrl}/api/flashcards/71/rate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ rating: 'easy' }),
  });
  const rated = await okRate.json();
  assert.equal(okRate.status, 200);
  assert.equal(rated.intervalDays, 15);
  assert.equal(rated.repetitions, 3);
});

test.after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});
