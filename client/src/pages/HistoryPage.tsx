import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, CopyPlus, History, Pencil, Search, Star, Trash2, X } from 'lucide-react';
import { request } from '../api/client.ts';
import type { PaginatedSessions, StudySession, SubjectWithTopics } from '../types.ts';
import { ConfirmModal } from '../components/ConfirmModal.tsx';
import { SessionModal } from '../components/SessionModal.tsx';
import { Badge } from '../components/ui/Badge.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Card } from '../components/ui/Card.tsx';
import { EmptyState } from '../components/ui/EmptyState.tsx';
import { Skeleton } from '../components/ui/Skeleton.tsx';
import { useToast } from '../components/ui/Toast.tsx';

export function HistoryPage() {
  const { showToast } = useToast();
  const [sessions, setSessions] = useState<PaginatedSessions>({
    items: [],
    total: 0,
    page: 1,
    limit: 15,
    totalPages: 1,
  });
  const [subjects, setSubjects] = useState<SubjectWithTopics[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [q, setQ] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [category, setCategory] = useState('');
  const [minFocus, setMinFocus] = useState('');
  const [sort, setSort] = useState<'date_desc' | 'date_asc' | 'minutes_desc'>('date_desc');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const [editingSession, setEditingSession] = useState<StudySession | null>(null);
  const [deletingSession, setDeletingSession] = useState<StudySession | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function load() {
    try {
      setError('');
      const params = new URLSearchParams({ page: String(page), limit: '12', sort });
      if (q.trim()) params.set('q', q.trim());
      if (subjectId) params.set('subjectId', subjectId);
      if (category) params.set('category', category);
      if (minFocus) params.set('minFocus', minFocus);
      if (from) params.set('from', from);
      if (to) params.set('to', to);

      const [historyData, subjectData] = await Promise.all([
        request<PaginatedSessions>(`/sessions?${params.toString()}`),
        subjects.length ? Promise.resolve(subjects) : request<SubjectWithTopics[]>('/subjects'),
      ]);
      setSessions(historyData);
      if (!subjects.length) setSubjects(subjectData);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load study history');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [page, q, subjectId, category, minFocus, sort, from, to]);

  async function logAgain(item: StudySession) {
    try {
      await request('/sessions', {
        method: 'POST',
        body: JSON.stringify({
          subjectId: item.subject_id,
          topicId: item.topic_id,
          minutes: item.minutes,
          category: item.category || 'Practice',
          focusRating: item.focus_rating || 4,
          studiedOn: new Date().toISOString().slice(0, 10),
          notes: item.notes || '',
        }),
      });
      showToast(`Logged ${item.minutes}m for ${item.subject} today`, 'success');
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to duplicate session', 'error');
    }
  }

  async function confirmDelete() {
    if (!deletingSession) return;
    setDeleting(true);
    try {
      await request(`/sessions/${deletingSession.id}`, { method: 'DELETE' });
      showToast('Study session deleted', 'success');
      setDeletingSession(null);
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to delete session', 'error');
    } finally {
      setDeleting(false);
    }
  }

  const hasFilters = Boolean(q || subjectId || category || from || to);

  return (
    <>
      <header className="page-header">
        <div>
          <span className="eyebrow">Activity log</span>
          <h1>Study history</h1>
          <p>Search, filter, edit, and manage all your recorded study sessions.</p>
        </div>
        <div style={{ color: 'var(--text-secondary)', fontSize: 13.5, fontWeight: 600 }}>
          {sessions.total} total {sessions.total === 1 ? 'session' : 'sessions'}
        </div>
      </header>

      {error && <div className="alert alert-danger">{error}</div>}

      <Card padded style={{ marginBottom: 20 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, alignItems: 'end' }}>
          <div className="field">
            <label htmlFor="history-search">Search</label>
            <div style={{ position: 'relative' }}>
              <Search
                size={15}
                style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
              />
              <input
                id="history-search"
                className="input"
                placeholder="Subject, topic, or notes..."
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                style={{ paddingLeft: 34 }}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="history-subject">Subject</label>
            <select
              id="history-subject"
              className="select"
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="history-category">Study type</label>
            <select
              id="history-category"
              className="select"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All types</option>
              <option value="Lecture">Lecture</option>
              <option value="Practice">Practice</option>
              <option value="Revision">Revision</option>
              <option value="Project">Project</option>
              <option value="Reading">Reading</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="history-focus">Min focus</label>
            <select
              id="history-focus"
              className="select"
              value={minFocus}
              onChange={(e) => {
                setMinFocus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Any focus</option>
              <option value="4">4+ stars</option>
              <option value="5">5 stars only</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="history-sort">Sort by</label>
            <select
              id="history-sort"
              className="select"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as typeof sort);
                setPage(1);
              }}
            >
              <option value="date_desc">Newest first</option>
              <option value="date_asc">Oldest first</option>
              <option value="minutes_desc">Longest duration</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="history-from">From</label>
            <input
              id="history-from"
              className="input"
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="field">
            <label htmlFor="history-to">To</label>
            <input
              id="history-to"
              className="input"
              type="date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
            />
          </div>

          {hasFilters && (
            <Button
              variant="secondary"
              onClick={() => {
                setQ('');
                setSubjectId('');
                setCategory('');
                setFrom('');
                setTo('');
                setPage(1);
              }}
            >
              <X size={14} />
              Clear
            </Button>
          )}
        </div>
      </Card>

      <Card className="table-wrap">
        {loading ? (
          <div style={{ padding: 20, display: 'grid', gap: 12 }}>
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} height={24} />
            ))}
          </div>
        ) : sessions.items.length ? (
          <table>
            <thead>
              <tr>
                <th>Subject / topic</th>
                <th>Type &amp; Focus</th>
                <th>Date</th>
                <th>Duration</th>
                <th>Notes</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {sessions.items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        className="subject-dot"
                        style={{ background: item.subjectColor || '#2563eb' }}
                      />
                      <div>
                        <b>{item.subject}</b>
                        <small>{item.topic || 'General study'}</small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Badge tone="neutral">{item.category || 'Practice'}</Badge>
                      {item.focus_rating && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, fontSize: 12, color: '#d97706', fontWeight: 600 }}>
                          <Star size={12} fill="#f59e0b" color="#f59e0b" />
                          {item.focus_rating}
                        </span>
                      )}
                    </div>
                  </td>
                  <td>{new Date(item.studied_on).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                  <td className="tabular-nums">{item.minutes} min</td>
                  <td>{item.notes || '—'}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => logAgain(item)}
                      title="Log again today"
                      aria-label="Log again today"
                    >
                      <CopyPlus size={15} color="var(--primary)" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setEditingSession(item)}
                      aria-label="Edit session"
                    >
                      <Pencil size={15} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeletingSession(item)}
                      aria-label="Delete session"
                    >
                      <Trash2 size={15} color="var(--danger)" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <EmptyState
            icon={<History size={20} />}
            title={hasFilters ? 'No sessions match your filters' : 'No study sessions recorded yet'}
            description={
              hasFilters
                ? 'Adjust your search or date filters to see more results.'
                : 'Log your first session from the Overview page.'
            }
          />
        )}
      </Card>

      {sessions.totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 }}>
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            Page {sessions.page} of {sessions.totalPages}
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={15} />
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= sessions.totalPages}
              onClick={() => setPage((p) => Math.min(sessions.totalPages, p + 1))}
            >
              Next
              <ChevronRight size={15} />
            </Button>
          </div>
        </div>
      )}

      <SessionModal
        open={Boolean(editingSession)}
        session={editingSession}
        subjects={subjects}
        onClose={() => setEditingSession(null)}
        onSaved={load}
      />

      <ConfirmModal
        open={Boolean(deletingSession)}
        title="Delete study session"
        message="Are you sure you want to delete this study session? This action cannot be undone."
        loading={deleting}
        onClose={() => setDeletingSession(null)}
        onConfirm={confirmDelete}
      />
    </>
  );
}
