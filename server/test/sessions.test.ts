import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { validateSession } from '../src/validation.js';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-auth-tests';
const { createApp } = await import('../src/app.js');
const { createToken } = await import('../src/auth.js');

const database = {
  query: async (sql: string, values?: unknown[]) => {
    if (sql.includes('SELECT COUNT(*) total FROM study_sessions')) {
      return [[{ total: 1 }]] as [any];
    }
    if (sql.includes('SELECT ss.*, s.name subject, s.color subjectColor')) {
      return [
        [
          {
            id: 21,
            user_id: 7,
            subject_id: 1,
            topic_id: null,
            minutes: 45,
            notes: 'Reviewed Express',
            studied_on: '2026-12-10',
            subject: 'Web Technology',
            subjectColor: '#2563eb',
            topic: null,
          },
        ],
      ] as [any];
    }
    if (sql.includes('SELECT id FROM subjects WHERE id=? AND user_id=?')) {
      return [Number(values?.[0]) === 999 ? [] : [{ id: Number(values?.[0]) }]] as [any];
    }
    if (sql.includes('SELECT id FROM topics WHERE id=? AND subject_id=?')) {
      return [Number(values?.[0]) === 888 ? [] : [{ id: Number(values?.[0]) }]] as [any];
    }
    if (sql.includes('INSERT INTO study_sessions')) {
      return [{ insertId: 22 }] as [any];
    }
    if (sql.includes('UPDATE study_sessions SET')) {
      return [{ affectedRows: values?.[5] === '999' ? 0 : 1 }] as [any];
    }
    if (sql.includes('DELETE FROM study_sessions WHERE id=? AND user_id=?')) {
      return [{ affectedRows: values?.[0] === '999' ? 0 : 1 }] as [any];
    }
    if (sql.includes('SELECT * FROM study_sessions WHERE id=?')) {
      return [[{ id: 21, subject_id: 1, minutes: 60 }]] as [any];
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

test('validateSession rejects >1440 minutes, invalid dates, and future dates', () => {
  assert.equal(validateSession({ subjectId: 1, minutes: 1441, studiedOn: '2026-12-10' }).valid, false);
  assert.equal(validateSession({ subjectId: 1, minutes: 30, studiedOn: '2026-02-30' }).valid, false);
  assert.equal(validateSession({ subjectId: 1, minutes: 30, studiedOn: '2099-01-01' }).valid, false);
});

test('GET /api/sessions returns paginated session history', async () => {
  const res = await fetch(`${baseUrl}/api/sessions?page=1&limit=10&q=Express`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.total, 1);
  assert.equal(body.items.length, 1);
  assert.equal(body.items[0].subject, 'Web Technology');
});

test('POST /api/sessions rejects mismatched topicId and unknown subject', async () => {
  const missingSubject = await fetch(`${baseUrl}/api/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ subjectId: 999, minutes: 30, studiedOn: '2026-12-10' }),
  });
  assert.equal(missingSubject.status, 404);

  const wrongTopic = await fetch(`${baseUrl}/api/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ subjectId: 1, topicId: 888, minutes: 30, studiedOn: '2026-12-10' }),
  });
  assert.equal(wrongTopic.status, 400);
});

test('PATCH and DELETE /api/sessions/:id update and delete owned sessions', async () => {
  const patchRes = await fetch(`${baseUrl}/api/sessions/21`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ subjectId: 1, minutes: 60, studiedOn: '2026-12-10', notes: 'Updated' }),
  });
  assert.equal(patchRes.status, 200);

  const missingDel = await fetch(`${baseUrl}/api/sessions/999`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(missingDel.status, 404);

  const okDel = await fetch(`${baseUrl}/api/sessions/21`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(okDel.status, 204);
});

test.after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});
