import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AnalyticsRange,
  AnalyticsReport,
  CategoryBreakdownItem,
  DailySeriesPoint,
  DatabaseClient,
  SubjectBreakdownItem,
  SubjectRecommendation,
} from './types.js';

const ranges: Record<AnalyticsRange, number | null> = { '7d': 6, '30d': 29, all: null };

interface AnalyticsRow {
  subjectId: number;
  subject: string;
  color?: string | null;
  targetHours: number | string | null;
  minutes: number | string | null;
  category?: string | null;
  focusRating?: number | string | null;
  studiedOn: Date | string | null;
}

export function normalizeRange(value = 'all'): AnalyticsRange {
  if (!Object.hasOwn(ranges, value)) {
    throw new Error('range must be 7d, 30d, or all');
  }
  return value as AnalyticsRange;
}

function dateKey(value: Date | string): string {
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function dateDifferenceInDays(first: string, second: string): number {
  return Math.round((Date.parse(`${first}T00:00:00Z`) - Date.parse(`${second}T00:00:00Z`)) / 86400000);
}

function calculateStreaks(rows: AnalyticsRow[], referenceDate: string): { active: number; longest: number } {
  const dates = [...new Set(rows.filter((row) => row.studiedOn).map((row) => dateKey(row.studiedOn!)))].sort().reverse();
  if (!dates.length) return { active: 0, longest: 0 };

  let longest = 1;
  let currentRun = 1;
  for (let index = 1; index < dates.length; index += 1) {
    if (dateDifferenceInDays(dates[index - 1], dates[index]) === 1) {
      currentRun += 1;
      if (currentRun > longest) longest = currentRun;
    } else {
      currentRun = 1;
    }
  }

  // An active streak must include today or yesterday relative to referenceDate.
  const daysSinceLatest = dateDifferenceInDays(referenceDate, dates[0]);
  if (daysSinceLatest > 1 || daysSinceLatest < 0) {
    return { active: 0, longest };
  }

  let active = 1;
  for (let index = 1; index < dates.length; index += 1) {
    if (dateDifferenceInDays(dates[index - 1], dates[index]) !== 1) break;
    active += 1;
  }

  return { active, longest };
}

function buildDailySeries(rows: AnalyticsRow[], range: AnalyticsRange, referenceDate: string): DailySeriesPoint[] {
  const byDate = new Map<string, number>();
  for (const row of rows) {
    if (!row.studiedOn || row.minutes === null || row.minutes === undefined) continue;
    const key = dateKey(row.studiedOn);
    byDate.set(key, (byDate.get(key) || 0) + Number(row.minutes));
  }

  const days = ranges[range];
  if (days === null) {
    return [...byDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, minutes]) => ({ date, minutes }));
  }

  const series: DailySeriesPoint[] = [];
  const endMs = Date.parse(`${referenceDate}T00:00:00Z`);
  for (let offset = days; offset >= 0; offset -= 1) {
    const key = new Date(endMs - offset * 86400000).toISOString().slice(0, 10);
    series.push({ date: key, minutes: byDate.get(key) || 0 });
  }
  return series;
}

function buildFixedWindowSeries(rows: AnalyticsRow[], days: number, referenceDate: string): DailySeriesPoint[] {
  const byDate = new Map<string, number>();
  for (const row of rows) {
    if (!row.studiedOn || row.minutes === null || row.minutes === undefined) continue;
    const key = dateKey(row.studiedOn);
    byDate.set(key, (byDate.get(key) || 0) + Number(row.minutes));
  }
  const series: DailySeriesPoint[] = [];
  const endMs = Date.parse(`${referenceDate}T00:00:00Z`);
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const key = new Date(endMs - offset * 86400000).toISOString().slice(0, 10);
    series.push({ date: key, minutes: byDate.get(key) || 0 });
  }
  return series;
}

function buildCategoryBreakdown(rows: AnalyticsRow[]): CategoryBreakdownItem[] {
  const map = new Map<string, { minutes: number; focusSum: number; focusCount: number }>();
  for (const row of rows) {
    if (row.minutes === null || row.minutes === undefined) continue;
    const cat = row.category || 'Practice';
    const entry = map.get(cat) || { minutes: 0, focusSum: 0, focusCount: 0 };
    entry.minutes += Number(row.minutes);
    if (row.focusRating !== null && row.focusRating !== undefined) {
      entry.focusSum += Number(row.focusRating);
      entry.focusCount += 1;
    }
    map.set(cat, entry);
  }
  return [...map.entries()]
    .map(([category, entry]) => ({
      category,
      minutes: entry.minutes,
      avgFocus: entry.focusCount > 0 ? Number((entry.focusSum / entry.focusCount).toFixed(1)) : null,
    }))
    .sort((a, b) => b.minutes - a.minutes);
}

function buildRecommendations(
  subjectBreakdown: SubjectBreakdownItem[],
  dailyPaceHours: number,
): SubjectRecommendation[] {
  const pace = Math.max(0.5, dailyPaceHours);
  return subjectBreakdown
    .filter((s) => s.targetHours > 0 && s.loggedHours < s.targetHours)
    .sort((a, b) => a.completionPercentage - b.completionPercentage)
    .slice(0, 3)
    .map((s) => {
      const remainingHours = Number((s.targetHours - s.loggedHours).toFixed(1));
      const etaDays = Math.ceil(remainingHours / pace);
      const reason =
        s.loggedHours === 0
          ? 'No hours logged yet in this period — schedule a kickoff block.'
          : `${s.completionPercentage}% complete — ${remainingHours}h remaining to reach your target.`;
      return {
        subjectId: s.subjectId,
        subject: s.subject,
        color: s.color,
        reason,
        remainingHours,
        etaDays,
      };
    });
}

export async function buildAnalyticsReport(
  database: DatabaseClient,
  userId: number,
  range = 'all',
  referenceDate = new Date().toISOString().slice(0, 10),
): Promise<AnalyticsReport> {
  const selectedRange = normalizeRange(range);
  const days = ranges[selectedRange];
  const dateClause = days === null ? '' : ` AND ss.studied_on >= DATE_SUB(CURDATE(), INTERVAL ${days} DAY)`;
  const [rows] = await database.query(
    `SELECT s.id subjectId, s.name subject, s.color, s.target_hours targetHours, ss.minutes, ss.category, ss.focus_rating focusRating, ss.studied_on studiedOn FROM subjects s LEFT JOIN study_sessions ss ON ss.subject_id=s.id AND ss.user_id=?${dateClause} WHERE s.user_id=? ORDER BY ss.studied_on DESC`,
    [userId, userId],
  );

  const subjects = new Map<
    number,
    { subjectId: number; subject: string; color: string; loggedHours: number; targetHours: number }
  >();
  const sessions: AnalyticsRow[] = [];

  for (const row of rows as AnalyticsRow[]) {
    if (!subjects.has(row.subjectId)) {
      subjects.set(row.subjectId, {
        subjectId: row.subjectId,
        subject: row.subject,
        color: row.color || '#2563eb',
        loggedHours: 0,
        targetHours: Number(row.targetHours || 0),
      });
    }
    if (row.minutes !== null && row.minutes !== undefined) {
      const subject = subjects.get(row.subjectId)!;
      subject.loggedHours += Number(row.minutes) / 60;
      sessions.push(row);
    }
  }

  const subjectBreakdown: SubjectBreakdownItem[] = [...subjects.values()].map((subject) => ({
    ...subject,
    loggedHours: Number(subject.loggedHours.toFixed(2)),
    targetHours: Number(subject.targetHours.toFixed(2)),
    completionPercentage:
      subject.targetHours > 0 ? Number(Math.min(100, (subject.loggedHours / subject.targetHours) * 100).toFixed(2)) : 0,
  }));

  const totalHours = Number((sessions.reduce((total, row) => total + Number(row.minutes), 0) / 60).toFixed(2));
  const streaks = calculateStreaks(sessions, referenceDate);
  const dailySeries = buildDailySeries(sessions, selectedRange, referenceDate);
  const periodDays = days !== null ? days + 1 : Math.max(1, dailySeries.length);
  const dailyPaceHours = totalHours / periodDays;

  const refMs = Date.parse(`${referenceDate}T00:00:00Z`);
  let thisWeekMinutes = 0;
  let lastWeekMinutes = 0;
  for (const row of sessions) {
    if (!row.studiedOn || row.minutes === null || row.minutes === undefined) continue;
    const diff = Math.round((refMs - Date.parse(`${dateKey(row.studiedOn)}T00:00:00Z`)) / 86400000);
    if (diff >= 0 && diff <= 6) thisWeekMinutes += Number(row.minutes);
    else if (diff >= 7 && diff <= 13) lastWeekMinutes += Number(row.minutes);
  }

  return {
    range: selectedRange,
    totalHours,
    activeStreakDays: streaks.active,
    longestStreakDays: streaks.longest,
    dailySeries,
    heatmap: buildFixedWindowSeries(sessions, 84, referenceDate),
    categoryBreakdown: buildCategoryBreakdown(sessions),
    recommendations: buildRecommendations(subjectBreakdown, dailyPaceHours),
    weekComparison: {
      thisWeekMinutes,
      lastWeekMinutes,
      deltaMinutes: thisWeekMinutes - lastWeekMinutes,
    },
    subjectBreakdown,
  };
}

function escapeCsv(value: unknown): string {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export async function writeAnalyticsExport(
  report: AnalyticsReport,
  userId: number,
  format: 'csv' | 'json',
): Promise<{ filePath: string; fileName: string }> {
  const exportDirectory = path.resolve(import.meta.dirname, '..', 'exports');
  await fs.mkdir(exportDirectory, { recursive: true });
  const fileName = `learning-progress-${userId}-${Date.now()}.${format}`;
  const filePath = path.join(exportDirectory, fileName);
  const content =
    format === 'json'
      ? JSON.stringify(report, null, 2)
      : [
          'Subject,Logged Hours,Target Hours,Completion Percentage',
          ...report.subjectBreakdown.map((subject) =>
            [subject.subject, subject.loggedHours, subject.targetHours, subject.completionPercentage]
              .map(escapeCsv)
              .join(','),
          ),
          '',
          `Total Hours,${report.totalHours}`,
          `Active Streak Days,${report.activeStreakDays}`,
          `Longest Streak Days,${report.longestStreakDays}`,
        ].join('\n');
  await fs.writeFile(filePath, content, 'utf8');
  return { filePath, fileName };
}
