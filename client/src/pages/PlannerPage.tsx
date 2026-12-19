import React, { useEffect, useState } from 'react';
import { Calendar, CalendarClock, CheckCircle2, ChevronLeft, ChevronRight, PlayCircle, Plus, Trash2 } from 'lucide-react';
import { request } from '../api/client.ts';
import type { ExamItem, PlanStatus, StudyPlan, SubjectWithTopics, WeeklyPlannerData } from '../types.ts';
import { ExamModal } from '../components/ExamModal.tsx';
import { PlanModal } from '../components/PlanModal.tsx';
import { Badge } from '../components/ui/Badge.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Card } from '../components/ui/Card.tsx';
import { Skeleton } from '../components/ui/Skeleton.tsx';
import { useToast } from '../components/ui/Toast.tsx';

function getMondayIso(date = new Date()): string {
  const day = date.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + diff));
  return monday.toISOString().slice(0, 10);
}

function addDaysIso(isoDate: string, days: number): string {
  const ms = Date.parse(`${isoDate}T00:00:00Z`) + days * 86400000;
  return new Date(ms).toISOString().slice(0, 10);
}

interface PlannerPageProps {
  onStartPlannedSession: (subjectId: number) => void;
}

export function PlannerPage({ onStartPlannedSession }: PlannerPageProps) {
  const { showToast } = useToast();
  const [weekStart, setWeekStart] = useState(() => getMondayIso());
  const [data, setData] = useState<WeeklyPlannerData>({
    weekStart,
    weekEnd: addDaysIso(weekStart, 6),
    items: [],
    actualByDate: {},
  });
  const [subjects, setSubjects] = useState<SubjectWithTopics[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDate, setModalDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [examModalOpen, setExamModalOpen] = useState(false);

  async function load() {
    try {
      setError('');
      const [planner, subjectList, examList] = await Promise.all([
        request<WeeklyPlannerData>(`/planner?weekStart=${weekStart}`),
        subjects.length ? Promise.resolve(subjects) : request<SubjectWithTopics[]>('/subjects'),
        request<ExamItem[]>('/exams'),
      ]);
      setData(planner);
      if (!subjects.length) setSubjects(subjectList.filter((s) => !s.isArchived));
      setExams(examList);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load weekly planner');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [weekStart]);

  async function updateStatus(plan: StudyPlan, status: PlanStatus) {
    try {
      await request(`/planner/${plan.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showToast(`Marked as ${status}`, 'success');
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to update plan', 'error');
    }
  }

  async function deletePlan(plan: StudyPlan) {
    try {
      await request(`/planner/${plan.id}`, { method: 'DELETE' });
      showToast('Removed study block', 'success');
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to delete study block', 'error');
    }
  }

  const days = Array.from({ length: 7 }, (_, i) => addDaysIso(weekStart, i));
  const todayIso = new Date().toISOString().slice(0, 10);

  const totalPlannedMinutes = data.items.reduce((sum, item) => sum + item.planned_minutes, 0);
  const totalActualMinutes = Object.values(data.actualByDate).reduce((sum, m) => sum + m, 0);
  const completedCount = data.items.filter((item) => item.status === 'completed').length;

  return (
    <>
      <header className="page-header">
        <div>
          <span className="eyebrow">Planning</span>
          <h1>Weekly Study Planner</h1>
          <p>Schedule your study blocks and compare planned vs. actual hours.</p>
        </div>
        <Button
          onClick={() => {
            setModalDate(todayIso >= weekStart && todayIso <= data.weekEnd ? todayIso : weekStart);
            setModalOpen(true);
          }}
        >
          <Plus size={16} />
          Add study block
        </Button>
      </header>

      {error && <div className="alert alert-danger">{error}</div>}

      <section className="stats-grid">
        <Card className="stat-card">
          <span>Planned this week</span>
          <strong className="tabular-nums">{(totalPlannedMinutes / 60).toFixed(1)}h</strong>
          <small>{data.items.length} scheduled blocks</small>
        </Card>
        <Card className="stat-card">
          <span>Actual logged</span>
          <strong className="tabular-nums">{(totalActualMinutes / 60).toFixed(1)}h</strong>
          <small>Across this week</small>
        </Card>
        <Card className="stat-card">
          <span>Adherence</span>
          <strong className="tabular-nums">
            {totalPlannedMinutes > 0 ? Math.min(100, Math.round((totalActualMinutes / totalPlannedMinutes) * 100)) : 0}%
          </strong>
          <small>Actual vs. planned time</small>
        </Card>
        <Card className="stat-card">
          <span>Completed blocks</span>
          <strong className="tabular-nums">
            {completedCount} / {data.items.length}
          </strong>
          <small>Marked done</small>
        </Card>
      </section>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Calendar size={17} color="var(--primary)" />
          <strong style={{ fontSize: 15 }}>
            {new Date(`${weekStart}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}
            {' – '}
            {new Date(`${data.weekEnd}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}
          </strong>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button variant="secondary" size="sm" onClick={() => setWeekStart(addDaysIso(weekStart, -7))}>
            <ChevronLeft size={15} />
            Prev week
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setWeekStart(getMondayIso())}>
            This week
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setWeekStart(addDaysIso(weekStart, 7))}>
            Next week
            <ChevronRight size={15} />
          </Button>
        </div>
      </div>

      {loading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
          {Array.from({ length: 7 }).map((_, i) => (
            <Card key={i} padded>
              <Skeleton height={18} width="60%" />
              <div style={{ marginTop: 12 }}>
                <Skeleton height={60} />
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
          {days.map((dayIso) => {
            const dayItems = data.items.filter((item) => String(item.planned_date).slice(0, 10) === dayIso);
            const actualMin = data.actualByDate[dayIso] || 0;
            const isToday = dayIso === todayIso;
            const label = new Date(`${dayIso}T00:00:00Z`).toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
              timeZone: 'UTC',
            });

            return (
              <Card
                key={dayIso}
                padded
                style={{
                  borderColor: isToday ? 'var(--primary)' : undefined,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <b style={{ fontSize: 13.5 }}>{label}</b>
                    {isToday && (
                      <span style={{ marginLeft: 6 }}>
                        <Badge tone="primary">Today</Badge>
                      </span>
                    )}
                    <small style={{ display: 'block', color: 'var(--text-muted)', fontSize: 11.5 }}>
                      Logged: {actualMin} min
                    </small>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      setModalDate(dayIso);
                      setModalOpen(true);
                    }}
                    aria-label={`Add study block on ${label}`}
                  >
                    <Plus size={15} />
                  </Button>
                </div>

                {dayItems.length ? (
                  <div style={{ display: 'grid', gap: 8 }}>
                    {dayItems.map((plan) => (
                      <div
                        key={plan.id}
                        style={{
                          padding: 10,
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--bg-app)',
                          borderLeft: `3px solid ${plan.subjectColor || '#2563eb'}`,
                          opacity: plan.status === 'skipped' ? 0.6 : 1,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                          <b
                            style={{
                              fontSize: 12.5,
                              textDecoration: plan.status === 'completed' ? 'line-through' : 'none',
                            }}
                          >
                            {plan.subject}
                          </b>
                          <span className="tabular-nums" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                            {plan.planned_minutes}m
                          </span>
                        </div>
                        {plan.topic && (
                          <small style={{ display: 'block', color: 'var(--text-muted)', fontSize: 11 }}>
                            {plan.topic}
                          </small>
                        )}
                        {plan.notes && (
                          <p style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4 }}>{plan.notes}</p>
                        )}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                updateStatus(plan, plan.status === 'completed' ? 'planned' : 'completed')
                              }
                              title={plan.status === 'completed' ? 'Mark as planned' : 'Mark completed'}
                            >
                              <CheckCircle2
                                size={14}
                                color={plan.status === 'completed' ? 'var(--success)' : 'var(--text-muted)'}
                              />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => onStartPlannedSession(plan.subject_id)}
                              title="Log / start session"
                            >
                              <PlayCircle size={14} color="var(--primary)" />
                            </Button>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => deletePlan(plan)}
                            aria-label="Delete planned block"
                          >
                            <Trash2 size={13} color="var(--text-muted)" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>No blocks scheduled</p>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <div style={{ marginTop: 28 }}>
        <div className="section-header">
          <div>
            <span className="eyebrow">Assessments</span>
            <h2>Upcoming Exams &amp; Readiness</h2>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setExamModalOpen(true)}>
            <Plus size={14} />
            Add exam
          </Button>
        </div>

        {exams.length ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 14 }}>
            {exams.map((exam) => (
              <Card key={exam.id} padded>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <CalendarClock size={16} color={exam.subjectColor || '#2563eb'} />
                    <div>
                      <b style={{ fontSize: 14 }}>{exam.title}</b>
                      <small style={{ display: 'block', color: 'var(--text-muted)', fontSize: 11.5 }}>
                        {exam.subject} · {exam.examDate}
                      </small>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={async () => {
                      await request(`/exams/${exam.id}`, { method: 'DELETE' });
                      showToast('Exam removed', 'success');
                      load();
                    }}
                    aria-label="Delete exam"
                  >
                    <Trash2 size={14} color="var(--text-muted)" />
                  </Button>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, fontSize: 12 }}>
                  <Badge tone={exam.daysRemaining <= 3 ? 'warning' : 'primary'}>
                    {exam.daysRemaining < 0
                      ? 'Past'
                      : exam.daysRemaining === 0
                        ? 'Today'
                        : `${exam.daysRemaining} days left`}
                  </Badge>
                  <span style={{ color: 'var(--text-secondary)' }}>
                    Readiness: <strong>{exam.readiness}%</strong>
                  </span>
                </div>
                <div className="progress-track" style={{ marginTop: 8 }}>
                  <i
                    className="progress-fill"
                    style={{ width: `${exam.readiness}%`, background: exam.subjectColor || '#2563eb' }}
                  />
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <Card padded>
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              No exams scheduled yet. Add an exam date to track countdowns and readiness scores.
            </p>
          </Card>
        )}
      </div>

      <PlanModal
        open={modalOpen}
        defaultDate={modalDate}
        subjects={subjects}
        onClose={() => setModalOpen(false)}
        onSaved={load}
      />

      <ExamModal
        open={examModalOpen}
        subjects={subjects}
        onClose={() => setExamModalOpen(false)}
        onSaved={load}
      />
    </>
  );
}
