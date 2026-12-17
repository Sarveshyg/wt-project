import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-auth-tests';
const { createApp } = await import('../src/app.js');
const { createToken } = await import('../src/auth.js');

let nextId = 100;

const database = {
  query: async (sql: string, values?: unknown[]) => {
    if (sql.includes('SELECT id FROM subjects WHERE id=? AND user_id=?')) {
      return [Number(values?.[0]) === 999 ? [] : [{ id: Number(values?.[0]) }]] as [any];
    }
    if (sql.includes('FROM subject_milestones WHERE subject_id=?')) {
      return [[{ id: 1, subjectId: 1, title: 'Finish Lab 1', dueDate: null, completed: 0 }]] as [any];
    }
    if (sql.includes('FROM subject_resources WHERE subject_id=?')) {
      return [[{ id: 2, subjectId: 1, title: 'MDN', url: 'https://developer.mozilla.org', kind: 'docs' }]] as [any];
    }
    if (sql.includes('INSERT INTO subject_milestones')) {
      return [{ insertId: 11 }] as [any];
    }
    if (sql.includes('SELECT id, subject_id subjectId, title, due_date dueDate, completed FROM subject_milestones WHERE id=?')) {
      return [[{ id: 11, subjectId: 1, title: 'Finish Lab 2', dueDate: null, completed: 1 }]] as [any];
    }
    if (sql.includes('UPDATE subject_milestones SET')) {
      return [{ affectedRows: 1 }] as [any];
    }
    if (sql.includes('INSERT INTO subject_resources')) {
      return [{ insertId: 12 }] as [any];
    }
    if (sql.includes('SELECT id, subject_id subjectId, title, url, kind FROM subject_resources WHERE id=?')) {
      return [[{ id: 12, subjectId: 1, title: 'Docs', url: 'https://nodejs.org', kind: 'docs' }]] as [any];
    }
    if (sql.includes('SELECT id, name, color, target_hours targetHours FROM subjects WHERE user_id=?')) {
      return [[{ id: 1, name: 'Web Technology', color: '#2563eb', targetHours: 30 }]] as [any];
    }
    if (sql.includes('SELECT id, name FROM subjects WHERE user_id=?')) {
      return [[]] as [any];
    }
    if (sql.includes('INSERT INTO subjects')) {
      nextId += 1;
      return [{ insertId: nextId }] as [any];
    }
    if (sql.includes('INSERT INTO topics') || sql.includes('INSERT INTO study_sessions')) {
      nextId += 1;
      return [{ insertId: nextId }] as [any];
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

test('subject details, milestones, and resource validation work as expected', async () => {
  const detailsRes = await fetch(`${baseUrl}/api/subjects/1/details`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const details = await detailsRes.json();
  assert.equal(detailsRes.status, 200);
  assert.equal(details.milestones.length, 1);
  assert.equal(details.resources.length, 1);

  const badResource = await fetch(`${baseUrl}/api/subjects/1/resources`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ title: 'Bad', url: 'ftp://invalid.local' }),
  });
  assert.equal(badResource.status, 400);

  const okResource = await fetch(`${baseUrl}/api/subjects/1/resources`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ title: 'Node Docs', url: 'https://nodejs.org', kind: 'docs' }),
  });
  assert.equal(okResource.status, 201);
});

test('account backup and restore export and import workspace data', async () => {
  const backupRes = await fetch(`${baseUrl}/api/account/backup`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const backup = await backupRes.json();
  assert.equal(backupRes.status, 200);
  assert.equal(backup.version, 2);
  assert.equal(backup.subjects.length, 1);

  const restoreRes = await fetch(`${baseUrl}/api/account/restore`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      subjects: [{ id: 50, name: 'Algorithms', color: '#7c3aed', targetHours: 25 }],
      topics: [{ subjectId: 50, name: 'Graphs', mastery: 60 }],
      sessions: [{ subjectName: 'Algorithms', minutes: 45, studiedOn: '2026-12-10', notes: 'BFS & DFS' }],
    }),
  });
  const summary = await restoreRes.json();
  assert.equal(restoreRes.status, 201);
  assert.equal(summary.importedSubjects, 1);
  assert.equal(summary.importedTopics, 1);
  assert.equal(summary.importedSessions, 1);
});

test.after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});
