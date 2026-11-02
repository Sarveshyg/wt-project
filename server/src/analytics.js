import fs from 'node:fs/promises';
import path from 'node:path';

const ranges = { '7d': 6, '30d': 29, all: null };

export function normalizeRange(value = 'all') {
  if (!Object.hasOwn(ranges, value)) throw new Error('range must be 7d, 30d, or all');
  return value;
}

function dateKey(value) {
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function dateDifferenceInDays(first, second) {
  return Math.round((Date.parse(`${first}T00:00:00Z`) - Date.parse(`${second}T00:00:00Z`)) / 86400000);
}

function activeStreakDays(rows) {
  const dates = [...new Set(rows.filter((row) => row.studiedOn).map((row) => dateKey(row.studiedOn)))].sort().reverse();
  if (!dates.length) return 0;
  let streak = 1;
  for (let index = 1; index < dates.length; index += 1) {
    if (dateDifferenceInDays(dates[index - 1], dates[index]) !== 1) break;
    streak += 1;
  }
  return streak;
}

export async function buildAnalyticsReport(database, userId, range = 'all') {
  const selectedRange = normalizeRange(range);
  const days = ranges[selectedRange];
  const dateClause = days === null ? '' : ` AND ss.studied_on >= DATE_SUB(CURDATE(), INTERVAL ${days} DAY)`;
  const [rows] = await database.query(`SELECT s.id subjectId, s.name subject, s.target_hours targetHours, ss.minutes, ss.studied_on studiedOn FROM subjects s LEFT JOIN study_sessions ss ON ss.subject_id=s.id AND ss.user_id=?${dateClause} ORDER BY ss.studied_on DESC`, [userId]);
  const subjects = new Map();
  const sessions = [];
  for (const row of rows) {
    if (!subjects.has(row.subjectId)) subjects.set(row.subjectId, { subjectId: row.subjectId, subject: row.subject, loggedHours: 0, targetHours: Number(row.targetHours || 0) });
    if (row.minutes !== null && row.minutes !== undefined) {
      const subject = subjects.get(row.subjectId);
      subject.loggedHours += Number(row.minutes) / 60;
      sessions.push(row);
    }
  }
  const subjectBreakdown = [...subjects.values()].map((subject) => ({ ...subject, loggedHours: Number(subject.loggedHours.toFixed(2)), targetHours: Number(subject.targetHours.toFixed(2)), completionPercentage: subject.targetHours > 0 ? Number(Math.min(100, (subject.loggedHours / subject.targetHours) * 100).toFixed(2)) : 0 }));
  const totalHours = Number(sessions.reduce((total, row) => total + Number(row.minutes), 0) / 60).toFixed(2);
  return { range: selectedRange, totalHours: Number(totalHours), activeStreakDays: activeStreakDays(sessions), subjectBreakdown };
}

function escapeCsv(value) {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export async function writeAnalyticsExport(report, userId, format) {
  const exportDirectory = path.resolve(process.cwd(), 'server', 'exports');
  await fs.mkdir(exportDirectory, { recursive: true });
  const fileName = `learning-progress-${userId}-${Date.now()}.${format}`;
  const filePath = path.join(exportDirectory, fileName);
  const content = format === 'json' ? JSON.stringify(report, null, 2) : [
    'Subject,Logged Hours,Target Hours,Completion Percentage',
    ...report.subjectBreakdown.map((subject) => [subject.subject, subject.loggedHours, subject.targetHours, subject.completionPercentage].map(escapeCsv).join(',')),
    '',
    `Total Hours,${report.totalHours}`,
    `Active Streak Days,${report.activeStreakDays}`
  ].join('\n');
  await fs.writeFile(filePath, content, 'utf8');
  return { filePath, fileName };
}
