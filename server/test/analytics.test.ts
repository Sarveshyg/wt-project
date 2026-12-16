import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { AddressInfo } from 'node:net';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-auth-tests';
const { createApp } = await import('../src/app.js');
const { createToken } = await import('../src/auth.js');
const { buildAnalyticsReport } = await import('../src/analytics.js');

const rows = [
  { subjectId: 1, subject: 'Web Technology', color: '#2563eb', targetHours: 4, minutes: 60, category: 'Practice', focusRating: 5, studiedOn: '2026-12-10' },
  { subjectId: 1, subject: 'Web Technology', color: '#2563eb', targetHours: 4, minutes: 30, category: 'Lecture', focusRating: 4, studiedOn: '2026-12-09' },
  { subjectId: 1, subject: 'Web Technology', color: '#2563eb', targetHours: 4, minutes: 30, category: 'Practice', focusRating: 3, studiedOn: '2026-12-08' },
  { subjectId: 2, subject: 'Computer Networks', color: '#7c3aed', targetHours: 8, minutes: null, category: null, focusRating: null, studiedOn: null },
];

const database = {
  query: async (sql: string) => (sql.includes('FROM subjects s LEFT JOIN study_sessions') ? [rows] : [[]]) as [any],
};
const token = createToken({ id: 7, role: 'student' });
const server = createApp({ database }).listen(0);
const baseUrl = await new Promise<string>((resolve) =>
  server.once('listening', () => {
    const address = server.address() as AddressInfo;
    resolve(`http://127.0.0.1:${address.port}`);
  }),
);

test('analytics summary returns totals, streak, dailySeries, and subject completion', async () => {
  const response = await fetch(`${baseUrl}/api/analytics/summary?range=30d`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const report = await response.json();
  assert.equal(response.status, 200);
  assert.equal(report.totalHours, 2);
  assert.equal(report.activeStreakDays, 3);
  assert.equal(report.longestStreakDays, 3);
  assert.equal(report.dailySeries.length, 30);
  assert.equal(report.heatmap.length, 84);
  assert.equal(report.categoryBreakdown.length, 2);
  assert.equal(report.recommendations.length, 2);
  assert.deepEqual(report.subjectBreakdown[0], {
    subjectId: 1,
    subject: 'Web Technology',
    color: '#2563eb',
    loggedHours: 2,
    targetHours: 4,
    completionPercentage: 50,
  });
  assert.equal(report.subjectBreakdown[1].completionPercentage, 0);
});

test('activeStreakDays resets to 0 when latest session is older than yesterday', async () => {
  const report = await buildAnalyticsReport(database, 7, 'all', '2026-12-20');
  assert.equal(report.activeStreakDays, 0);
  assert.equal(report.longestStreakDays, 3);
});

test('analytics summary rejects unsupported ranges', async () => {
  const response = await fetch(`${baseUrl}/api/analytics/summary?range=5d`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(response.status, 400);
});

test('analytics export returns downloadable JSON and CSV files', async () => {
  const jsonResponse = await fetch(`${baseUrl}/api/analytics/export?format=json&range=7d`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const jsonReport = await jsonResponse.json();
  assert.equal(jsonResponse.status, 200);
  assert.equal(jsonReport.activeStreakDays, 3);
  const csvResponse = await fetch(`${baseUrl}/api/analytics/export?format=csv`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const csv = await csvResponse.text();
  assert.equal(csvResponse.status, 200);
  assert.match(csv, /Subject,Logged Hours,Target Hours,Completion Percentage/);
  assert.match(csv, /Web Technology,2,4,50/);
});

test.after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await fs.rm(path.resolve(process.cwd(), 'exports'), { recursive: true, force: true });
});
