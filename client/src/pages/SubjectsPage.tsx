import React, { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Archive, ArchiveRestore, BookOpen, FolderKanban, Layers, Pencil, PlayCircle, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { request } from '../api/client.ts';
import type { DueFlashcard, SubjectWithTopics, Topic } from '../types.ts';
import { ConfirmModal } from '../components/ConfirmModal.tsx';
import { DueReviewModal } from '../components/DueReviewModal.tsx';
import { FlashcardsModal } from '../components/FlashcardsModal.tsx';
import { SubjectModal } from '../components/SubjectModal.tsx';
import { SubjectWorkspaceModal } from '../components/SubjectWorkspaceModal.tsx';
import { Badge } from '../components/ui/Badge.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Card } from '../components/ui/Card.tsx';
import { EmptyState } from '../components/ui/EmptyState.tsx';
import { Skeleton } from '../components/ui/Skeleton.tsx';
import { useToast } from '../components/ui/Toast.tsx';

interface SubjectsPageProps {
  onLogSessionForSubject: (subjectId: number) => void;
}

function masteryTone(mastery: number) {
  if (mastery >= 75) return 'success' as const;
  if (mastery >= 40) return 'primary' as const;
  return 'warning' as const;
}

export function SubjectsPage({ onLogSessionForSubject }: SubjectsPageProps) {
  const { showToast } = useToast();
  const [subjects, setSubjects] = useState<SubjectWithTopics[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'default' | 'name' | 'mastery' | 'progress'>('default');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<SubjectWithTopics | null>(null);
  const [deletingSubject, setDeletingSubject] = useState<SubjectWithTopics | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [newTopicNames, setNewTopicNames] = useState<Record<number, string>>({});
  const [editingTopic, setEditingTopic] = useState<{ id: number; name: string } | null>(null);
  const [flashcardTopic, setFlashcardTopic] = useState<Topic | null>(null);
  const [workspaceSubject, setWorkspaceSubject] = useState<SubjectWithTopics | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [dueCount, setDueCount] = useState(0);
  const [dueModalOpen, setDueModalOpen] = useState(false);

  async function load() {
    try {
      setError('');
      const [data, dueCards] = await Promise.all([
        request<SubjectWithTopics[]>('/subjects'),
        request<DueFlashcard[]>('/flashcards/due'),
      ]);
      setSubjects(data);
      setDueCount(dueCards.length);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load subjects');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = subjects.filter(
      (subject) =>
        (showArchived || !subject.isArchived) &&
        (!q ||
          subject.name.toLowerCase().includes(q) ||
          subject.topics.some((topic) => topic.name.toLowerCase().includes(q))),
    );
    if (sortBy === 'name') return [...list].sort((a, b) => a.name.localeCompare(b.name));
    if (sortBy === 'mastery') return [...list].sort((a, b) => b.mastery - a.mastery);
    if (sortBy === 'progress') {
      const pct = (s: SubjectWithTopics) => (s.targetHours > 0 ? s.loggedMinutes / 60 / s.targetHours : 0);
      return [...list].sort((a, b) => pct(b) - pct(a));
    }
    return list;
  }, [subjects, query, sortBy, showArchived]);

  async function toggleArchiveSubject(subject: SubjectWithTopics) {
    try {
      await request(`/subjects/${subject.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ archived: !subject.isArchived }),
      });
      showToast(subject.isArchived ? `Restored "${subject.name}"` : `Archived "${subject.name}"`, 'success');
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to update subject archive state', 'error');
    }
  }

  const totalTopics = subjects.reduce((sum, s) => sum + s.topics.length, 0);
  const avgMastery = subjects.length
    ? Math.round(subjects.reduce((sum, s) => sum + s.mastery, 0) / subjects.length)
    : 0;
  const totalLoggedHours = subjects.reduce((sum, s) => sum + s.loggedMinutes / 60, 0);
  const totalTargetHours = subjects.reduce((sum, s) => sum + s.targetHours, 0);

  async function confirmDeleteSubject() {
    if (!deletingSubject) return;
    setDeleting(true);
    try {
      await request(`/subjects/${deletingSubject.id}`, { method: 'DELETE' });
      showToast(`Deleted "${deletingSubject.name}"`, 'success');
      setDeletingSubject(null);
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to delete subject', 'error');
    } finally {
      setDeleting(false);
    }
  }

  async function addTopic(event: FormEvent, subjectId: number) {
    event.preventDefault();
    const name = (newTopicNames[subjectId] || '').trim();
    if (!name) return;
    try {
      await request<Topic>(`/subjects/${subjectId}/topics`, {
        method: 'POST',
        body: JSON.stringify({ name, mastery: 0 }),
      });
      setNewTopicNames((prev) => ({ ...prev, [subjectId]: '' }));
      showToast('Topic added', 'success');
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to add topic', 'error');
    }
  }

  async function updateTopicMastery(topic: Topic, mastery: number) {
    setSubjects((prev) =>
      prev.map((subject) => {
        if (subject.id !== topic.subjectId) return subject;
        const topics = subject.topics.map((t) => (t.id === topic.id ? { ...t, mastery } : t));
        const avg = topics.length ? Math.round(topics.reduce((s, t) => s + t.mastery, 0) / topics.length) : 0;
        return { ...subject, topics, mastery: avg };
      }),
    );
    try {
      await request(`/topics/${topic.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ mastery }),
      });
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to update mastery', 'error');
      load();
    }
  }

  async function saveTopicName(topic: Topic) {
    if (!editingTopic || !editingTopic.name.trim()) {
      setEditingTopic(null);
      return;
    }
    try {
      await request(`/topics/${topic.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: editingTopic.name.trim() }),
      });
      setEditingTopic(null);
      showToast('Topic renamed', 'success');
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to rename topic', 'error');
    }
  }

  async function deleteTopic(topic: Topic) {
    try {
      await request(`/topics/${topic.id}`, { method: 'DELETE' });
      showToast(`Removed "${topic.name}"`, 'success');
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to delete topic', 'error');
    }
  }

  return (
    <>
      <header className="page-header">
        <div>
          <span className="eyebrow">Curriculum</span>
          <h1>My subjects</h1>
          <p>Organize your subjects, manage syllabus topics, and track mastery levels.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {dueCount > 0 && (
            <Button variant="secondary" onClick={() => setDueModalOpen(true)}>
              <Sparkles size={15} color="var(--primary)" />
              Review Due ({dueCount})
            </Button>
          )}
          <Button
            onClick={() => {
              setEditingSubject(null);
              setModalOpen(true);
            }}
          >
            <Plus size={16} />
            Add subject
          </Button>
        </div>
      </header>

      {error && <div className="alert alert-danger">{error}</div>}

      <section className="stats-grid">
        <Card className="stat-card">
          <span>Subjects</span>
          <strong className="tabular-nums">{subjects.length}</strong>
          <small>Active curriculum</small>
        </Card>
        <Card className="stat-card">
          <span>Total topics</span>
          <strong className="tabular-nums">{totalTopics}</strong>
          <small>Across all subjects</small>
        </Card>
        <Card className="stat-card">
          <span>Average mastery</span>
          <strong className="tabular-nums">{avgMastery}%</strong>
          <small>Self-assessed readiness</small>
        </Card>
        <Card className="stat-card">
          <span>Hours logged</span>
          <strong className="tabular-nums">
            {totalLoggedHours.toFixed(1)}h / {totalTargetHours.toFixed(0)}h
          </strong>
          <small>Curriculum target progress</small>
        </Card>
      </section>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <div style={{ position: 'relative', flex: '1 1 240px' }}>
          <Search
            size={15}
            style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
          />
          <input
            className="input"
            placeholder="Search subjects or topics..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ paddingLeft: 36 }}
          />
        </div>
        <select
          className="select"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          style={{ width: 'auto', minWidth: 180 }}
          aria-label="Sort subjects"
        >
          <option value="default">Sort: Default order</option>
          <option value="name">Sort: Name (A–Z)</option>
          <option value="mastery">Sort: Highest mastery</option>
          <option value="progress">Sort: Goal completion</option>
        </select>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text-secondary)', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
          />
          Show archived
        </label>
      </div>

      {loading ? (
        <div style={{ display: 'grid', gap: 16 }}>
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} padded>
              <Skeleton height={22} width="35%" />
              <div style={{ marginTop: 12 }}>
                <Skeleton height={12} width="65%" />
              </div>
            </Card>
          ))}
        </div>
      ) : !filtered.length ? (
        <Card padded>
          <EmptyState
            icon={<BookOpen size={20} />}
            title={subjects.length ? 'No matching subjects' : 'No subjects yet'}
            description={
              subjects.length
                ? 'Try clearing your search filter.'
                : 'Create your first subject to start tracking topics and study hours.'
            }
            action={
              !subjects.length && (
                <Button
                  onClick={() => {
                    setEditingSubject(null);
                    setModalOpen(true);
                  }}
                >
                  <Plus size={15} />
                  Add subject
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <div style={{ display: 'grid', gap: 18 }}>
          {filtered.map((subject) => {
            const loggedHours = subject.loggedMinutes / 60;
            const completion =
              subject.targetHours > 0 ? Math.min(100, Math.round((loggedHours / subject.targetHours) * 100)) : 0;

            return (
              <Card key={subject.id} padded>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="subject-dot" style={{ background: subject.color, width: 12, height: 12 }} />
                    <h2 style={{ fontSize: 18 }}>{subject.name}</h2>
                    <Badge tone={masteryTone(subject.mastery)}>{subject.mastery}% mastery</Badge>
                    {subject.isArchived && <Badge tone="neutral">Archived</Badge>}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Button variant="secondary" size="sm" onClick={() => setWorkspaceSubject(subject)}>
                      <FolderKanban size={14} />
                      Milestones &amp; Links
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => onLogSessionForSubject(subject.id)}>
                      <PlayCircle size={14} />
                      Log session
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => toggleArchiveSubject(subject)}
                      title={subject.isArchived ? 'Restore subject' : 'Archive subject'}
                      aria-label={subject.isArchived ? `Restore ${subject.name}` : `Archive ${subject.name}`}
                    >
                      {subject.isArchived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        setEditingSubject(subject);
                        setModalOpen(true);
                      }}
                      aria-label={`Edit ${subject.name}`}
                    >
                      <Pencil size={15} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeletingSubject(subject)}
                      aria-label={`Delete ${subject.name}`}
                    >
                      <Trash2 size={15} color="var(--danger)" />
                    </Button>
                  </div>
                </div>

                <div className="progress-label" style={{ marginTop: 14 }}>
                  <span>{completion}% of target hours</span>
                  <span className="tabular-nums">
                    {loggedHours.toFixed(1)}h / {subject.targetHours.toFixed(1)}h
                  </span>
                </div>
                <div className="progress-track">
                  <i className="progress-fill" style={{ width: `${completion}%`, background: subject.color }} />
                </div>

                <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <span className="eyebrow">Topics ({subject.topics.length})</span>
                  </div>

                  {subject.topics.length ? (
                    <div style={{ display: 'grid', gap: 10, marginBottom: 14 }}>
                      {subject.topics.map((topic) => (
                        <div
                          key={topic.id}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'minmax(160px, 1fr) minmax(140px, 200px) auto',
                            alignItems: 'center',
                            gap: 12,
                            padding: '8px 12px',
                            background: 'var(--bg-app)',
                            borderRadius: 'var(--radius-sm)',
                          }}
                        >
                          {editingTopic?.id === topic.id ? (
                            <input
                              className="input"
                              value={editingTopic.name}
                              autoFocus
                              onChange={(e) => setEditingTopic({ id: topic.id, name: e.target.value })}
                              onBlur={() => saveTopicName(topic)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') saveTopicName(topic);
                                if (e.key === 'Escape') setEditingTopic(null);
                              }}
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => setEditingTopic({ id: topic.id, name: topic.name })}
                              title="Click to rename topic"
                              style={{
                                background: 'transparent',
                                border: 0,
                                textAlign: 'left',
                                fontWeight: 500,
                                fontSize: 13.5,
                                padding: 0,
                                color: 'var(--text-primary)',
                              }}
                            >
                              {topic.name}
                            </button>
                          )}

                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={topic.mastery}
                              aria-label={`Mastery for ${topic.name}`}
                              onChange={(e) => updateTopicMastery(topic, Number(e.target.value))}
                              style={{ flex: 1, accentColor: subject.color }}
                            />
                            <span className="tabular-nums" style={{ fontSize: 12, fontWeight: 600, minWidth: 34 }}>
                              {topic.mastery}%
                            </span>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setFlashcardTopic(topic)}
                              title="Open flashcards & review"
                            >
                              <Layers size={14} />
                              Cards
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => deleteTopic(topic)}
                              aria-label={`Delete topic ${topic.name}`}
                            >
                              <Trash2 size={14} color="var(--text-muted)" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 12 }}>
                      No topics added yet. Break this subject into topics to track mastery.
                    </p>
                  )}

                  <form onSubmit={(e) => addTopic(e, subject.id)} style={{ display: 'flex', gap: 8 }}>
                    <input
                      className="input"
                      placeholder="Add a topic (e.g. Memory Management)..."
                      value={newTopicNames[subject.id] || ''}
                      onChange={(e) => setNewTopicNames((prev) => ({ ...prev, [subject.id]: e.target.value }))}
                      maxLength={160}
                    />
                    <Button type="submit" variant="secondary" size="sm">
                      <Plus size={14} />
                      Add topic
                    </Button>
                  </form>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <SubjectModal
        open={modalOpen}
        subject={editingSubject}
        onClose={() => setModalOpen(false)}
        onSaved={load}
      />

      <ConfirmModal
        open={Boolean(deletingSubject)}
        title="Delete subject"
        message={`Are you sure you want to delete "${deletingSubject?.name}"? All of its topics and study sessions will also be permanently removed.`}
        loading={deleting}
        onClose={() => setDeletingSubject(null)}
        onConfirm={confirmDeleteSubject}
      />

      <FlashcardsModal
        open={Boolean(flashcardTopic)}
        topic={flashcardTopic}
        onClose={() => setFlashcardTopic(null)}
        onMasteryUpdated={load}
      />

      <SubjectWorkspaceModal
        open={Boolean(workspaceSubject)}
        subject={workspaceSubject}
        onClose={() => setWorkspaceSubject(null)}
      />

      <DueReviewModal
        open={dueModalOpen}
        onClose={() => setDueModalOpen(false)}
        onCompleted={load}
      />
    </>
  );
}
