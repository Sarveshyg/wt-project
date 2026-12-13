import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-auth-tests';
const { createApp } = await import('../src/app.js');
const { createToken } = await import('../src/auth.js');

const database = {
  query: async (sql: string, values?: unknown[]) => {
    if (sql.includes('FROM subjects s') && sql.includes('GROUP BY s.id')) {
      return [
        [{ id: 1, name: 'Web Technology', color: '#2563eb', targetHours: 30, loggedMinutes: 90 }],
      ] as [any];
    }
    if (sql.includes('SELECT t.id, t.subject_id subjectId, t.name, t.mastery')) {
      return [
        [
          { id: 10, subjectId: 1, name: 'HTML & CSS', mastery: 80 },
          { id: 11, subjectId: 1, name: 'React & TypeScript', mastery: 60 },
        ],
      ] as [any];
    }
    if (sql.includes('SELECT id FROM subjects WHERE id=? AND user_id=?')) {
      return [values?.[0] === '999' ? [] : [{ id: 1 }]] as [any];
    }
    if (sql.includes('INSERT INTO topics')) {
      return [{ insertId: 12 }] as [any];
    }
    if (sql.includes('SELECT id, subject_id subjectId, name, mastery FROM topics WHERE id=?')) {
      return [[{ id: 12, subjectId: 1, name: 'Express APIs', mastery: 50 }]] as [any];
    }
    if (sql.includes('UPDATE topics t JOIN subjects s')) {
      return [{ affectedRows: 1 }] as [any];
    }
    if (sql.includes('DELETE t FROM topics t JOIN subjects s')) {
      return [{ affectedRows: values?.[0] === '999' ? 0 : 1 }] as [any];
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

test('GET /api/subjects returns structured subjects with nested topics and mastery', async () => {
  const res = await fetch(`${baseUrl}/api/subjects`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.length, 1);
  assert.equal(body[0].loggedMinutes, 90);
  assert.equal(body[0].mastery, 70);
  assert.equal(body[0].topics.length, 2);
});

test('POST /api/subjects/:id/topics validates mastery and subject ownership', async () => {
  const bad = await fetch(`${baseUrl}/api/subjects/1/topics`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ name: 'Testing', mastery: 150 }),
  });
  assert.equal(bad.status, 400);

  const missing = await fetch(`${baseUrl}/api/subjects/999/topics`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ name: 'Testing', mastery: 50 }),
  });
  assert.equal(missing.status, 404);

  const ok = await fetch(`${baseUrl}/api/subjects/1/topics`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ name: 'Express APIs', mastery: 50 }),
  });
  assert.equal(ok.status, 201);
});

test('PATCH /api/topics/:id and DELETE /api/topics/:id enforce validation and ownership', async () => {
  const invalid = await fetch(`${baseUrl}/api/topics/12`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ mastery: -5 }),
  });
  assert.equal(invalid.status, 400);

  const okPatch = await fetch(`${baseUrl}/api/topics/12`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ mastery: 50 }),
  });
  assert.equal(okPatch.status, 200);

  const notFound = await fetch(`${baseUrl}/api/topics/999`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(notFound.status, 404);

  const okDel = await fetch(`${baseUrl}/api/topics/12`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(okDel.status, 204);
});

test.after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});
