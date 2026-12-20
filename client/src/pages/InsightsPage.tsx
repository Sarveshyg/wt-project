import React, { useEffect, useState } from 'react';
import { Award, BarChart3, CheckCircle2, Download, Flame, Lightbulb, Lock, Printer, Star, Target, TrendingUp, Trophy } from 'lucide-react';
import { downloadFile, request } from '../api/client.ts';
import type { AchievementsReport, AnalyticsRange, AnalyticsReport, DailySeriesPoint, WeeklyQuestsReport } from '../types.ts';
import { Badge } from '../components/ui/Badge.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Card } from '../components/ui/Card.tsx';
import { EmptyState } from '../components/ui/EmptyState.tsx';
import { Skeleton } from '../components/ui/Skeleton.tsx';
import { useToast } from '../components/ui/Toast.tsx';

function DailyTrendChart({ series }: { series: DailySeriesPoint[] }) {
  const [hovered, setHovered] = useState<DailySeriesPoint | null>(null);

  if (!series.length) {
    return (
      <EmptyState
        icon={<BarChart3 size={20} />}
        title="No study activity yet"
        description="Log study sessions to visualize your daily consistency."
      />
    );
  }

  const maxMinutes = Math.max(60, ...series.map((point) => point.minutes));
  const chartHeight = 170;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: 24, marginBottom: 10 }}>
        <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
          {hovered ? (
            <>
              <strong>{hovered.date}</strong>: {(hovered.minutes / 60).toFixed(1)}h ({hovered.minutes} min)
            </>
          ) : (
            'Hover a bar to inspect daily study time'
          )}
        </span>
        <span className="eyebrow">{series.length} days shown</span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${series.length}, minmax(6px, 1fr))`,
          alignItems: 'end',
          gap: series.length > 20 ? 3 : 8,
          height: chartHeight,
          padding: '12px 8px 0',
          borderBottom: '1px solid var(--border)',
        }}
      >
        {series.map((point) => {
          const heightPct = Math.max(point.minutes > 0 ? 6 : 2, Math.round((point.minutes / maxMinutes) * 100));
          const isHovered = hovered?.date === point.date;
          return (
            <div
              key={point.date}
              onMouseEnter={() => setHovered(point)}
              onMouseLeave={() => setHovered(null)}
              title={`${point.date}: ${point.minutes} min`}
              style={{
                height: `${heightPct}%`,
                borderRadius: '4px 4px 0 0',
                background:
                  point.minutes === 0
                    ? 'var(--bg-subtle)'
                    : isHovered
                      ? 'var(--primary-hover)'
                      : 'var(--primary)',
                transition: 'background 0.15s ease, height 0.2s ease',
                cursor: 'pointer',
              }}
            />
          );
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, fontSize: 11.5, color: 'var(--text-muted)' }}>
        <span>{series[0]?.date}</span>
        <span>{series[series.length - 1]?.date}</span>
      </div>
    </div>
  );
}

export function InsightsPage() {
  const { showToast } = useToast();
  const [range, setRange] = useState<AnalyticsRange>('30d');
  const [report, setReport] = useState<AnalyticsReport>({
    range: '30d',
    totalHours: 0,
    activeStreakDays: 0,
    longestStreakDays: 0,
    dailySeries: [],
    subjectBreakdown: [],
  });
  const [achievements, setAchievements] = useState<AchievementsReport | null>(null);
  const [quests, setQuests] = useState<WeeklyQuestsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    Promise.all([
      request<AnalyticsReport>(`/analytics/summary?range=${range}`),
      request<AchievementsReport>('/achievements'),
      request<WeeklyQuestsReport>('/quests'),
    ])
      .then(([data, ach, questData]) => {
        setReport(data);
        setAchievements(ach);
        setQuests(questData);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Unable to load analytics'))
      .finally(() => setLoading(false));
  }, [range]);

  async function handleExport(format: 'csv' | 'json') {
    try {
      await downloadFile(`/analytics/export?format=${format}&range=${range}`, `learning-progress.${format}`);
      showToast(`Exported ${format.toUpperCase()} report`, 'success');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to export report', 'error');
    }
  }

  const series = report.dailySeries || [];
  const activeDaysCount = series.filter((d) => d.minutes > 0).length;
  const dailyAvgHours = series.length ? report.totalHours / series.length : 0;
  const totalLogged = report.subjectBreakdown.reduce((sum, s) => sum + s.loggedHours, 0);

  return (
    <>
      <header className="page-header">
        <div>
          <span className="eyebrow">Analytics</span>
          <h1>Insights &amp; Trends</h1>
          <p>Analyze study consistency, time allocation, and subject goal pacing.</p>
        </div>
        <div className="export-actions no-print">
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer size={15} />
            Print
          </Button>
          <Button variant="secondary" onClick={() => handleExport('csv')}>
            <Download size={15} />
            Export CSV
          </Button>
          <Button variant="secondary" onClick={() => handleExport('json')}>
            <Download size={15} />
            Export JSON
          </Button>
        </div>
      </header>

      {error && <div className="alert alert-danger">{error}</div>}

      <section className="analytics-toolbar">
        <div className="field">
          <label htmlFor="insights-range">Reporting period</label>
          <select
            id="insights-range"
            className="select"
            value={range}
            onChange={(e) => setRange(e.target.value as AnalyticsRange)}
          >
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="all">All Time</option>
          </select>
        </div>
        <Badge tone="primary">{activeDaysCount} active study days</Badge>
      </section>

      <section className="stats-grid">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="stat-card">
              <Skeleton height={14} width="50%" />
              <div style={{ margin: '10px 0 6px' }}>
                <Skeleton height={26} width="40%" />
              </div>
              <Skeleton height={12} width="65%" />
            </Card>
          ))
        ) : (
          <>
            <Card className="stat-card">
              <span>Total study time</span>
              <strong className="tabular-nums">{report.totalHours.toFixed(1)}h</strong>
              <small>Selected period: {range}</small>
            </Card>
            <Card className="stat-card">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Flame size={13} color="#f59e0b" />
                Active streak
              </span>
              <strong className="tabular-nums">{report.activeStreakDays} days</strong>
              <small>Consecutive days up to today</small>
            </Card>
            <Card className="stat-card">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Trophy size={13} color="#2563eb" />
                Longest streak
              </span>
              <strong className="tabular-nums">{report.longestStreakDays || 0} days</strong>
              <small>Personal best in period</small>
            </Card>
            <Card className="stat-card">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Target size={13} color="#059669" />
                Daily average
              </span>
              <strong className="tabular-nums">{dailyAvgHours.toFixed(1)}h</strong>
              <small>Average per day</small>
            </Card>
          </>
        )}
      </section>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>
        <Card padded>
          <div style={{ marginBottom: 16 }}>
            <span className="eyebrow">Consistency</span>
            <h2 style={{ fontSize: 18, marginTop: 4 }}>Daily study trend</h2>
          </div>
          {loading ? <Skeleton height={180} /> : <DailyTrendChart series={series} />}
        </Card>

        <Card padded>
          <div style={{ marginBottom: 16 }}>
            <span className="eyebrow">Distribution</span>
            <h2 style={{ fontSize: 18, marginTop: 4 }}>Time by subject</h2>
          </div>

          {loading ? (
            <Skeleton height={180} />
          ) : !report.subjectBreakdown.length ? (
            <EmptyState
              icon={<BarChart3 size={20} />}
              title="No subjects yet"
              description="Add subjects to see how your study time is distributed."
            />
          ) : (
            <div style={{ display: 'grid', gap: 14 }}>
              <div
                style={{
                  display: 'flex',
                  height: 12,
                  borderRadius: 'var(--radius-full)',
                  overflow: 'hidden',
                  background: 'var(--bg-subtle)',
                }}
              >
                {report.subjectBreakdown.map((subject) => {
                  const share = totalLogged > 0 ? (subject.loggedHours / totalLogged) * 100 : 0;
                  if (share <= 0) return null;
                  return (
                    <div
                      key={subject.subjectId}
                      title={`${subject.subject}: ${share.toFixed(0)}%`}
                      style={{
                        width: `${share}%`,
                        background: subject.color || '#2563eb',
                      }}
                    />
                  );
                })}
              </div>

              {report.subjectBreakdown.map((subject) => {
                const share = totalLogged > 0 ? Math.round((subject.loggedHours / totalLogged) * 100) : 0;
                const remaining = Math.max(0, subject.targetHours - subject.loggedHours);
                return (
                  <div
                    key={subject.subjectId}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                      paddingBottom: 10,
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                      <span className="subject-dot" style={{ background: subject.color || '#2563eb' }} />
                      <div>
                        <b style={{ fontSize: 13.5 }}>{subject.subject}</b>
                        <small style={{ display: 'block', color: 'var(--text-muted)', fontSize: 11.5 }}>
                          {remaining > 0 ? `${remaining.toFixed(1)}h remaining to target` : 'Target reached'}
                        </small>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <b className="tabular-nums" style={{ fontSize: 13.5 }}>
                        {subject.loggedHours.toFixed(1)}h
                      </b>
                      <small style={{ display: 'block', color: 'var(--text-muted)', fontSize: 11.5 }}>
                        {share}% of total
                      </small>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {report.heatmap && report.heatmap.length > 0 && (
        <Card padded style={{ marginTop: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div>
              <span className="eyebrow">Consistency</span>
              <h2 style={{ fontSize: 18, marginTop: 4 }}>12-Week Activity Heatmap</h2>
            </div>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Last 84 days</span>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(12, minmax(12px, 1fr))',
              gap: 5,
            }}
          >
            {Array.from({ length: 12 }, (_, weekIdx) => (
              <div key={weekIdx} style={{ display: 'grid', gap: 5 }}>
                {report.heatmap!.slice(weekIdx * 7, weekIdx * 7 + 7).map((day) => {
                  const intensity =
                    day.minutes === 0
                      ? 'var(--bg-subtle)'
                      : day.minutes < 30
                        ? '#bfdbfe'
                        : day.minutes < 60
                          ? '#60a5fa'
                          : day.minutes < 120
                            ? '#2563eb'
                            : '#1e40af';
                  return (
                    <div
                      key={day.date}
                      title={`${day.date}: ${day.minutes} min`}
                      style={{
                        height: 14,
                        borderRadius: 3,
                        background: intensity,
                      }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </Card>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20, marginTop: 20 }}>
        <Card padded>
          <div style={{ marginBottom: 14 }}>
            <span className="eyebrow">Focus quality</span>
            <h2 style={{ fontSize: 18, marginTop: 4 }}>Study Type Breakdown</h2>
          </div>
          {report.categoryBreakdown && report.categoryBreakdown.length ? (
            <div style={{ display: 'grid', gap: 10 }}>
              {report.categoryBreakdown.map((item) => (
                <div
                  key={item.category}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '9px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-app)',
                  }}
                >
                  <b style={{ fontSize: 13.5 }}>{item.category}</b>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    {item.avgFocus !== null && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 12, color: '#d97706', fontWeight: 600 }}>
                        <Star size={12} fill="#f59e0b" color="#f59e0b" />
                        {item.avgFocus}
                      </span>
                    )}
                    <span className="tabular-nums" style={{ fontSize: 13, fontWeight: 600 }}>
                      {(item.minutes / 60).toFixed(1)}h
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Log sessions to see category focus patterns.</p>
          )}
        </Card>

        <Card padded>
          <div style={{ marginBottom: 14 }}>
            <span className="eyebrow">Smart pacing</span>
            <h2 style={{ fontSize: 18, marginTop: 4, display: 'flex', alignItems: 'center', gap: 7 }}>
              <Lightbulb size={17} color="#f59e0b" />
              Focus Recommendations
            </h2>
          </div>
          {report.recommendations && report.recommendations.length ? (
            <div style={{ display: 'grid', gap: 10 }}>
              {report.recommendations.map((rec) => (
                <div
                  key={rec.subjectId}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-app)',
                    borderLeft: `3px solid ${rec.color}`,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 }}>
                    <b style={{ fontSize: 13.5 }}>{rec.subject}</b>
                    {rec.etaDays !== null && <Badge tone="primary">~{rec.etaDays}d to target</Badge>}
                  </div>
                  <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{rec.reason}</p>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>All subject targets are on track or reached!</p>
          )}
        </Card>
      </div>

      {achievements && (
        <Card padded style={{ marginTop: 20 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <div>
              <span className="eyebrow">Gamification</span>
              <h2 style={{ fontSize: 18, marginTop: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Award size={18} color="var(--primary)" />
                Level {achievements.level} Learner
              </h2>
            </div>
            <div style={{ minWidth: 220 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 5 }}>
                <span className="tabular-nums">{achievements.xp} XP</span>
                <span className="tabular-nums">Next: {achievements.nextLevelXp} XP</span>
              </div>
              <div className="progress-track">
                <i
                  className="progress-fill"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(
                        ((achievements.xp - achievements.currentLevelXp) /
                          Math.max(1, achievements.nextLevelXp - achievements.currentLevelXp)) *
                          100,
                      ),
                    )}%`,
                    background: 'var(--primary)',
                  }}
                />
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
            {achievements.badges.map((badge) => (
              <div
                key={badge.id}
                style={{
                  padding: 14,
                  borderRadius: 'var(--radius-sm)',
                  border: `1px solid ${badge.unlocked ? 'var(--primary-border)' : 'var(--border)'}`,
                  background: badge.unlocked ? 'var(--primary-soft)' : 'var(--bg-app)',
                  opacity: badge.unlocked ? 1 : 0.72,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <b style={{ fontSize: 13.5 }}>{badge.title}</b>
                  {badge.unlocked ? (
                    <Badge tone="success">Unlocked</Badge>
                  ) : (
                    <Lock size={14} color="var(--text-muted)" />
                  )}
                </div>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8 }}>{badge.description}</p>
                <small style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>{badge.progress}</small>
              </div>
            ))}
          </div>
        </Card>
      )}

      {(quests || report.weekComparison) && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20, marginTop: 20 }}>
          {report.weekComparison && (
            <Card padded>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                <TrendingUp size={18} color="var(--primary)" />
                <h2 style={{ fontSize: 18 }}>Week-over-Week Digest</h2>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                <div style={{ padding: 12, borderRadius: 'var(--radius-sm)', background: 'var(--bg-app)' }}>
                  <small style={{ color: 'var(--text-muted)', display: 'block', fontSize: 11.5 }}>This week</small>
                  <strong className="tabular-nums" style={{ fontSize: 18 }}>
                    {(report.weekComparison.thisWeekMinutes / 60).toFixed(1)}h
                  </strong>
                </div>
                <div style={{ padding: 12, borderRadius: 'var(--radius-sm)', background: 'var(--bg-app)' }}>
                  <small style={{ color: 'var(--text-muted)', display: 'block', fontSize: 11.5 }}>Last week</small>
                  <strong className="tabular-nums" style={{ fontSize: 18 }}>
                    {(report.weekComparison.lastWeekMinutes / 60).toFixed(1)}h
                  </strong>
                </div>
                <div style={{ padding: 12, borderRadius: 'var(--radius-sm)', background: 'var(--bg-app)' }}>
                  <small style={{ color: 'var(--text-muted)', display: 'block', fontSize: 11.5 }}>Change</small>
                  <strong
                    className="tabular-nums"
                    style={{
                      fontSize: 18,
                      color: report.weekComparison.deltaMinutes >= 0 ? 'var(--success)' : 'var(--danger)',
                    }}
                  >
                    {report.weekComparison.deltaMinutes >= 0 ? '+' : ''}
                    {(report.weekComparison.deltaMinutes / 60).toFixed(1)}h
                  </strong>
                </div>
              </div>
            </Card>
          )}

          {quests && (
            <Card padded>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <div>
                  <span className="eyebrow">Weekly Quests</span>
                  <h2 style={{ fontSize: 18, marginTop: 2 }}>Active Challenges</h2>
                </div>
                <Badge tone="primary">+{quests.bonusXp} Bonus XP</Badge>
              </div>
              <div style={{ display: 'grid', gap: 10 }}>
                {quests.quests.map((quest) => (
                  <div
                    key={quest.id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      background: quest.completed ? 'var(--success-soft)' : 'var(--bg-app)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <div>
                      <b style={{ fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                        {quest.completed && <CheckCircle2 size={14} color="var(--success)" />}
                        {quest.title}
                      </b>
                      <small style={{ color: 'var(--text-secondary)', fontSize: 12 }}>{quest.description}</small>
                    </div>
                    <Badge tone={quest.completed ? 'success' : 'neutral'}>
                      {quest.current}/{quest.target} · +{quest.xpReward}XP
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}
    </>
  );
}
