import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, CalendarClock, Download, MoreHorizontal, Plus, Sparkles } from 'lucide-react';
import { downloadFile, request } from '../api/client.ts';
import type { AnalyticsRange, AnalyticsReport, AppView, DashboardData, ExamItem, SubjectWithTopics, User } from '../types.ts';
import { StudyTimer } from '../components/StudyTimer.tsx';
import { SessionForm } from '../components/SessionForm.tsx';
import { SubjectModal } from '../components/SubjectModal.tsx';
import { Badge } from '../components/ui/Badge.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Card } from '../components/ui/Card.tsx';
import { EmptyState } from '../components/ui/EmptyState.tsx';
import { Skeleton } from '../components/ui/Skeleton.tsx';
import { useToast } from '../components/ui/Toast.tsx';

const dateKey = (value: string | Date): string => new Date(value).toISOString().slice(0, 10);

const rangeStart = (range: AnalyticsRange): string => {
  if (range === 'all') return '';
  const date = new Date();
  date.setDate(date.getDate() - (range === '7d' ? 6 : 29));
  return dateKey(date);
};

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

interface OverviewPageProps {
  user: User;
  preselectedSubjectId?: number | null;
  onNavigate: (view: AppView) => void;
  onLogout: () => void;
}

export function OverviewPage({ user, preselectedSubjectId, onNavigate, onLogout }: OverviewPageProps) {
  const { showToast } = useToast();
  const [data, setData] = useState<DashboardData>({ summary: {}, subjects: [], recent: [] });
  const [subjectList, setSubjectList] = useState<SubjectWithTopics[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsReport>({
    range: 'all',
    totalHours: 0,
    activeStreakDays: 0,
    subjectBreakdown: [],
  });
  const [range, setRange] = useState<AnalyticsRange>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [durationMinutes, setDurationMinutes] = useState<number | null>(null);
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<SubjectWithTopics | null>(null);
  const [exams, setExams] = useState<ExamItem[]>([]);

  async function load() {
    try {
      setError('');
      const [dashboard, report, subjects, examList] = await Promise.all([
        request<DashboardData>('/dashboard'),
        request<AnalyticsReport>(`/analytics/summary?range=${range}`),
        request<SubjectWithTopics[]>('/subjects'),
        request<ExamItem[]>('/exams'),
      ]);
      setData(dashboard);
      setAnalytics(report);
      setSubjectList(subjects.filter((s) => !s.isArchived));
      setExams(examList.filter((e) => e.daysRemaining >= 0).slice(0, 3));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load dashboard');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [range]);

  async function handleExport(format: 'csv' | 'json') {
    try {
      await downloadFile(`/analytics/export?format=${format}&range=${range}`, `learning-progress.${format}`);
      showToast(`Exported ${format.toUpperCase()} report`, 'success');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to export report', 'error');
    }
  }

  const start = rangeStart(range);
  const recent = data.recent.filter((item) => !start || dateKey(item.studied_on) >= start);
  const colors = new Map(data.subjects.map((subject) => [subject.id, subject.color]));

  return (
    <>
      <header className="page-header">
        <div>
          <span className="eyebrow">Learning overview</span>
          <h1>
            {getGreeting()}, {user.name.split(' ')[0]} <Sparkles size={22} className="spark" style={{ verticalAlign: 'middle' }} />
          </h1>
          <p>Small consistent steps make remarkable progress.</p>
        </div>
        <Button variant="secondary" onClick={onLogout}>
          Sign out
        </Button>
      </header>

      {error && <div className="alert alert-danger">{error}</div>}

      <section className="analytics-toolbar">
        <div className="field">
          <label htmlFor="period-select">Reporting period</label>
          <select
            id="period-select"
            className="select"
            value={range}
            onChange={(event) => setRange(event.target.value as AnalyticsRange)}
          >
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="all">All Time</option>
          </select>
        </div>
        <div className="export-actions">
          <Button variant="secondary" onClick={() => handleExport('csv')}>
            <Download size={15} />
            Export CSV
          </Button>
          <Button variant="secondary" onClick={() => handleExport('json')}>
            <Download size={15} />
            Export JSON
          </Button>
        </div>
      </section>

      <section className="stats-grid">
        {loading ? (
          Array.from({ length: 4 }).map((_, index) => (
            <Card key={index} className="stat-card">
              <Skeleton height={12} width="55%" />
              <div style={{ margin: '10px 0 8px' }}>
                <Skeleton height={28} width="45%" />
              </div>
              <Skeleton height={12} width="70%" />
            </Card>
          ))
        ) : (
          <>
            <Card className="stat-card">
              <span>Today&apos;s goal</span>
              <strong className="tabular-nums">
                {data.summary.todayMinutes || 0} / {data.summary.dailyGoalMinutes || 90}m
              </strong>
              <div className="progress-track" style={{ marginTop: 6 }}>
                <i
                  className="progress-fill"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(((data.summary.todayMinutes || 0) / (data.summary.dailyGoalMinutes || 90)) * 100),
                    )}%`,
                    background: 'var(--primary)',
                  }}
                />
              </div>
            </Card>
            <Card className="stat-card">
              <span>Total study time</span>
              <strong className="tabular-nums">{analytics.totalHours.toFixed(1)}h</strong>
              <small>Selected period: {range}</small>
            </Card>
            <Card className="stat-card">
              <span>Active streak</span>
              <strong className="tabular-nums">{analytics.activeStreakDays} days</strong>
              <small>Consecutive study days</small>
            </Card>
            <Card className="stat-card">
              <span>Average session</span>
              <strong className="tabular-nums">{data.summary.avgSession || 0}m</strong>
              <small>{data.summary.sessions || 0} total sessions</small>
            </Card>
          </>
        )}
      </section>

      <div className="content-grid">
        <section>
          {exams.length > 0 && (
            <div style={{ marginBottom: 26 }}>
              <div className="section-header">
                <div>
                  <span className="eyebrow">Deadlines</span>
                  <h2>Upcoming exams</h2>
                </div>
                <Button variant="ghost" size="sm" onClick={() => onNavigate('planner')}>
                  Manage exams
                  <ArrowRight size={14} />
                </Button>
              </div>
              <div className="subject-grid">
                {exams.map((exam) => (
                  <Card key={exam.id} padded>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <CalendarClock size={16} color={exam.subjectColor || '#2563eb'} />
                        <b style={{ fontSize: 14 }}>{exam.title}</b>
                      </div>
                      <Badge tone={exam.daysRemaining <= 3 ? 'warning' : 'primary'}>
                        {exam.daysRemaining === 0 ? 'Today' : `${exam.daysRemaining}d left`}
                      </Badge>
                    </div>
                    <small style={{ display: 'block', color: 'var(--text-muted)', marginTop: 4 }}>
                      {exam.subject} · {exam.examDate}
                    </small>
                    <div className="progress-label" style={{ marginTop: 12 }}>
                      <span>Readiness</span>
                      <span className="tabular-nums">{exam.readiness}%</span>
                    </div>
                    <div className="progress-track">
                      <i className="progress-fill" style={{ width: `${exam.readiness}%`, background: exam.subjectColor || '#2563eb' }} />
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}
          <div className="section-header">
            <div>
              <span className="eyebrow">Your curriculum</span>
              <h2>Subject progress</h2>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setEditingSubject(null);
                  setSubjectModalOpen(true);
                }}
              >
                <Plus size={14} />
                Add
              </Button>
              <Button variant="ghost" size="sm" onClick={() => onNavigate('subjects')}>
                View all
                <ArrowRight size={14} />
              </Button>
            </div>
          </div>

          <div className="subject-grid">
            {analytics.subjectBreakdown.map((subject) => (
              <Card className="subject-card" key={subject.subjectId}>
                <div className="subject-top">
                  <span className="subject-dot" style={{ background: colors.get(subject.subjectId) || '#2563eb' }} />
                  <b>{subject.subject}</b>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="subject-menu-btn"
                    onClick={() => {
                      const found = subjectList.find((s) => s.id === subject.subjectId) || null;
                      setEditingSubject(found);
                      setSubjectModalOpen(true);
                    }}
                    aria-label={`Edit ${subject.subject}`}
                  >
                    <MoreHorizontal size={16} />
                  </Button>
                </div>
                <div className="progress-label">
                  <span>{subject.completionPercentage}% complete</span>
                  <span className="tabular-nums">
                    {subject.loggedHours.toFixed(1)}h / {subject.targetHours.toFixed(1)}h
                  </span>
                </div>
                <div className="progress-track">
                  <i
                    className="progress-fill"
                    style={{
                      width: `${subject.completionPercentage}%`,
                      background: colors.get(subject.subjectId) || '#2563eb',
                    }}
                  />
                </div>
                <small>{subject.loggedHours ? 'You are building momentum' : 'Ready for your first session'}</small>
              </Card>
            ))}
          </div>

          <div className="section-header recent-section">
            <div>
              <span className="eyebrow">Activity log</span>
              <h2>Recent sessions</h2>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('history')}>
              Full history
              <ArrowRight size={14} />
            </Button>
          </div>

          <Card className="table-wrap">
            {recent.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Subject / topic</th>
                    <th>Date</th>
                    <th>Duration</th>
                    <th>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <b>{item.subject}</b>
                        <small>{item.topic || 'General study'}</small>
                      </td>
                      <td>{new Date(item.studied_on).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</td>
                      <td className="tabular-nums">{item.minutes} min</td>
                      <td>{item.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <EmptyState
                icon={<BookOpen size={20} />}
                title="No sessions in this period"
                description="Use the timer or session form on the right to log your first study session."
              />
            )}
          </Card>
        </section>

        <div className="tools-panel">
          <StudyTimer onUseDuration={setDurationMinutes} />
          <SessionForm
            subjects={subjectList}
            onSaved={load}
            durationMinutes={durationMinutes}
            preselectedSubjectId={preselectedSubjectId}
          />
        </div>
      </div>

      <SubjectModal
        open={subjectModalOpen}
        subject={editingSubject}
        onClose={() => setSubjectModalOpen(false)}
        onSaved={load}
      />
    </>
  );
}
