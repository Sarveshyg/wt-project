import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-auth-tests';
const { createApp } = await import('../src/app.js');
const { createToken, hashPassword } = await import('../src/auth.js');

const existingHash = await hashPassword('old-password-123');
const queries: { sql: string; values?: unknown[] }[] = [];

const database = {
  query: async (sql: string, values?: unknown[]) => {
    queries.push({ sql, values });
    if (sql.includes('SELECT id FROM users WHERE email=? AND id<>?')) {
      return [values?.[0] === 'taken@example.com' ? [{ id: 99 }] : []] as [any];
    }
    if (sql.includes('SELECT id, name, email, role') && sql.includes('FROM users WHERE id=?')) {
      return [[{ id: 7, name: 'Updated Learner', email: 'updated@example.com', role: 'student', daily_goal_minutes: 90 }]] as [any];
    }
    if (sql.includes('SELECT password_hash FROM users WHERE id=?')) {
      return [[{ password_hash: existingHash }]] as [any];
    }
    if (sql.includes('DELETE FROM subjects WHERE id=? AND user_id=?')) {
      return [{ affectedRows: values?.[1] === 7 ? 1 : 0 }] as [any];
    }
    return [[{ insertId: 10, affectedRows: 1 }]] as [any];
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

test('PATCH /api/auth/me updates profile and rejects duplicate emails', async () => {
  const conflict = await fetch(`${baseUrl}/api/auth/me`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ name: 'Alex', email: 'taken@example.com' }),
  });
  assert.equal(conflict.status, 409);

  const ok = await fetch(`${baseUrl}/api/auth/me`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ name: 'Updated Learner', email: 'updated@example.com' }),
  });
  const body = await ok.json();
  assert.equal(ok.status, 200);
  assert.equal(body.user.name, 'Updated Learner');
});

test('PATCH /api/auth/password validates current password before updating', async () => {
  const wrong = await fetch(`${baseUrl}/api/auth/password`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ currentPassword: 'wrong-password', newPassword: 'new-password-123' }),
  });
  assert.equal(wrong.status, 401);

  const ok = await fetch(`${baseUrl}/api/auth/password`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ currentPassword: 'old-password-123', newPassword: 'new-password-123' }),
  });
  assert.equal(ok.status, 200);
});

test('DELETE /api/subjects/:id scopes deletion to authenticated user', async () => {
  const res = await fetch(`${baseUrl}/api/subjects/5`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(res.status, 204);
  const deleteQuery = queries.find((q) => q.sql.includes('DELETE FROM subjects WHERE id=? AND user_id=?'));
  assert.deepEqual(deleteQuery?.values, ['5', 7]);
});

test.after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});
