import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-auth-tests';
const { createApp } = await import('../src/app.js');
const { createToken } = await import('../src/auth.js');

const rows = [
  { subjectId: 1, subject: 'Web Technology', targetHours: 4, minutes: 60, studiedOn: '2026-12-10' },
  { subjectId: 1, subject: 'Web Technology', targetHours: 4, minutes: 30, studiedOn: '2026-12-09' },
  { subjectId: 1, subject: 'Web Technology', targetHours: 4, minutes: 30, studiedOn: '2026-12-08' },
  { subjectId: 2, subject: 'Computer Networks', targetHours: 8, minutes: null, studiedOn: null }
];

const database = { query: async (sql) => sql.includes('FROM subjects s LEFT JOIN study_sessions') ? [rows] : [[]] };
const token = createToken({ id: 7, role: 'student' });
const server = createApp({ database }).listen(0);
const baseUrl = await new Promise((resolve) => server.once('listening', () => resolve(`http://127.0.0.1:${server.address().port}`)));

test('analytics summary returns totals, streak, and subject completion', async () => {
  const response = await fetch(`${baseUrl}/api/analytics/summary?range=30d`, { headers: { Authorization: `Bearer ${token}` } });
  const report = await response.json();
  assert.equal(response.status, 200);
  assert.equal(report.totalHours, 2);
  assert.equal(report.activeStreakDays, 3);
  assert.deepEqual(report.subjectBreakdown[0], { subjectId: 1, subject: 'Web Technology', loggedHours: 2, targetHours: 4, completionPercentage: 50 });
  assert.equal(report.subjectBreakdown[1].completionPercentage, 0);
});

test('analytics summary rejects unsupported ranges', async () => {
  const response = await fetch(`${baseUrl}/api/analytics/summary?range=5d`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(response.status, 400);
});

test('analytics export returns downloadable JSON and CSV files', async () => {
  const jsonResponse = await fetch(`${baseUrl}/api/analytics/export?format=json&range=7d`, { headers: { Authorization: `Bearer ${token}` } });
  const jsonReport = await jsonResponse.json();
  assert.equal(jsonResponse.status, 200);
  assert.equal(jsonReport.activeStreakDays, 3);
  const csvResponse = await fetch(`${baseUrl}/api/analytics/export?format=csv`, { headers: { Authorization: `Bearer ${token}` } });
  const csv = await csvResponse.text();
  assert.equal(csvResponse.status, 200);
  assert.match(csv, /Subject,Logged Hours,Target Hours,Completion Percentage/);
  assert.match(csv, /Web Technology,2,4,50/);
});

test.after(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await fs.rm(path.resolve(process.cwd(), 'server', 'exports'), { recursive: true, force: true });
});
