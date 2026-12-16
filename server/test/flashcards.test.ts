import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-auth-tests';
const { createApp } = await import('../src/app.js');
const { createToken } = await import('../src/auth.js');

const database = {
  query: async (sql: string, values?: unknown[]) => {
    if (sql.includes('SELECT t.id FROM topics t JOIN subjects s')) {
      return [Number(values?.[0]) === 999 ? [] : [{ id: Number(values?.[0]) }]] as [any];
    }
    if (sql.includes('FROM flashcards WHERE topic_id=?')) {
      return [
        [
          {
            id: 41,
            topicId: 1,
            question: 'What is normalization?',
            answer: 'Organizing tables to reduce redundancy.',
            confidence: 50,
            lastReviewedAt: null,
          },
        ],
      ] as [any];
    }
    if (sql.includes('INSERT INTO flashcards')) {
      return [{ insertId: 42 }] as [any];
    }
    if (sql.includes('SELECT id, topic_id topicId')) {
      return [[{ id: 42, topicId: 1, question: 'What is 3NF?', answer: 'No transitive dependencies.', confidence: 0 }]] as [any];
    }
    if (sql.includes('UPDATE flashcards SET') && sql.includes('WHERE id=? AND user_id=?')) {
      return [{ affectedRows: 1 }] as [any];
    }
    if (sql.includes('DELETE FROM flashcards WHERE id=? AND user_id=?')) {
      return [{ affectedRows: values?.[0] === '999' ? 0 : 1 }] as [any];
    }
    if (sql.includes('UPDATE flashcards SET confidence=?') || sql.includes('UPDATE topics SET mastery=?')) {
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

test('GET and POST /api/topics/:id/flashcards manage topic decks', async () => {
  const listRes = await fetch(`${baseUrl}/api/topics/1/flashcards`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const list = await listRes.json();
  assert.equal(listRes.status, 200);
  assert.equal(list.length, 1);

  const badCreate = await fetch(`${baseUrl}/api/topics/1/flashcards`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ question: '', answer: '' }),
  });
  assert.equal(badCreate.status, 400);

  const createRes = await fetch(`${baseUrl}/api/topics/1/flashcards`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ question: 'What is 3NF?', answer: 'No transitive dependencies.' }),
  });
  assert.equal(createRes.status, 201);
});

test('POST /api/topics/:id/review updates topic mastery from review accuracy', async () => {
  const res = await fetch(`${baseUrl}/api/topics/1/review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      results: [
        { flashcardId: 41, known: true },
        { flashcardId: 42, known: false },
        { flashcardId: 43, known: true },
        { flashcardId: 44, known: true },
      ],
    }),
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.knownCount, 3);
  assert.equal(body.reviewedCount, 4);
  assert.equal(body.mastery, 75);
});

test('DELETE /api/flashcards/:id enforces ownership', async () => {
  const missing = await fetch(`${baseUrl}/api/flashcards/999`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(missing.status, 404);

  const ok = await fetch(`${baseUrl}/api/flashcards/42`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(ok.status, 204);
});

test.after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});
