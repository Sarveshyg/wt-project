import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-auth-tests';
const { createApp } = await import('../src/app.js');
const { createToken } = await import('../src/auth.js');

const database = {
  query: async (sql: string, values?: unknown[]) => {
    if (sql.includes('FROM study_notes n') && sql.includes('WHERE n.id=?')) {
      return [[{ id: 61, subjectId: 1, topicId: null, title: 'HTTP Notes', content: '# Status Codes', pinned: 1 }]] as [any];
    }
    if (sql.includes('FROM study_notes n')) {
      return [[{ id: 61, subjectId: 1, topicId: null, title: 'HTTP Notes', content: '# Status Codes', pinned: 0 }]] as [any];
    }
    if (sql.includes('SELECT id FROM subjects WHERE id=? AND user_id=?')) {
      return [Number(values?.[0]) === 999 ? [] : [{ id: Number(values?.[0]) }]] as [any];
    }
    if (sql.includes('INSERT INTO study_notes')) {
      return [{ insertId: 61 }] as [any];
    }
    if (sql.includes('UPDATE study_notes SET')) {
      return [{ affectedRows: values?.[1] === '999' ? 0 : 1 }] as [any];
    }
    if (sql.includes('DELETE FROM study_notes WHERE id=? AND user_id=?')) {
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

test('GET, POST, PATCH, and DELETE /api/notes manage study notes', async () => {
  const listRes = await fetch(`${baseUrl}/api/notes?q=HTTP`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const list = await listRes.json();
  assert.equal(listRes.status, 200);
  assert.equal(list.length, 1);

  const badCreate = await fetch(`${baseUrl}/api/notes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ title: '' }),
  });
  assert.equal(badCreate.status, 400);

  const okCreate = await fetch(`${baseUrl}/api/notes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ subjectId: 1, title: 'HTTP Notes', content: '# Status Codes' }),
  });
  assert.equal(okCreate.status, 201);

  const patchRes = await fetch(`${baseUrl}/api/notes/61`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ pinned: true }),
  });
  assert.equal(patchRes.status, 200);

  const delMissing = await fetch(`${baseUrl}/api/notes/999`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(delMissing.status, 404);

  const delOk = await fetch(`${baseUrl}/api/notes/61`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(delOk.status, 204);
});

test.after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});
