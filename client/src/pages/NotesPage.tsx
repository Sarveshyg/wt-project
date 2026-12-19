import React, { useEffect, useState, type FormEvent } from 'react';
import { Eye, FileText, Pencil, Pin, Plus, Search, Trash2 } from 'lucide-react';
import { request } from '../api/client.ts';
import type { StudyNote, SubjectWithTopics } from '../types.ts';
import { Badge } from '../components/ui/Badge.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Card } from '../components/ui/Card.tsx';
import { EmptyState } from '../components/ui/EmptyState.tsx';
import { useToast } from '../components/ui/Toast.tsx';

function renderSimpleMarkdown(text: string) {
  return text.split('\n').map((line, index) => {
    if (line.startsWith('### ')) return <h4 key={index} style={{ margin: '10px 0 4px', fontSize: 15 }}>{line.slice(4)}</h4>;
    if (line.startsWith('## ')) return <h3 key={index} style={{ margin: '12px 0 6px', fontSize: 17 }}>{line.slice(3)}</h3>;
    if (line.startsWith('# ')) return <h2 key={index} style={{ margin: '14px 0 6px', fontSize: 20 }}>{line.slice(2)}</h2>;
    if (line.startsWith('- ') || line.startsWith('* ')) {
      return (
        <li key={index} style={{ marginLeft: 18, fontSize: 13.5, lineHeight: 1.6 }}>
          {line.slice(2)}
        </li>
      );
    }
    if (!line.trim()) return <br key={index} />;
    return (
      <p key={index} style={{ fontSize: 13.5, lineHeight: 1.65, marginBottom: 4 }}>
        {line}
      </p>
    );
  });
}

export function NotesPage() {
  const { showToast } = useToast();
  const [notes, setNotes] = useState<StudyNote[]>([]);
  const [subjects, setSubjects] = useState<SubjectWithTopics[]>([]);
  const [q, setQ] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [selected, setSelected] = useState<StudyNote | null>(null);
  const [previewMode, setPreviewMode] = useState(false);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (subjectFilter) params.set('subjectId', subjectFilter);

      const [noteRows, subjectRows] = await Promise.all([
        request<StudyNote[]>(`/notes?${params.toString()}`),
        subjects.length ? Promise.resolve(subjects) : request<SubjectWithTopics[]>('/subjects'),
      ]);
      setNotes(noteRows);
      if (!subjects.length) setSubjects(subjectRows.filter((s) => !s.isArchived));
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to load notes', 'error');
    }
  }

  useEffect(() => {
    load();
  }, [q, subjectFilter]);

  function startNewNote() {
    setSelected(null);
    setTitle('');
    setContent('');
    setSubjectId('');
    setTopicId('');
    setPreviewMode(false);
  }

  function selectNote(note: StudyNote) {
    setSelected(note);
    setTitle(note.title);
    setContent(note.content);
    setSubjectId(note.subjectId ? String(note.subjectId) : '');
    setTopicId(note.topicId ? String(note.topicId) : '');
  }

  async function saveNote(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) {
      showToast('Note title is required', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        content,
        subjectId: subjectId ? Number(subjectId) : null,
        topicId: topicId ? Number(topicId) : null,
      };
      if (selected) {
        const updated = await request<StudyNote>(`/notes/${selected.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setSelected(updated);
        showToast('Note updated', 'success');
      } else {
        const created = await request<StudyNote>('/notes', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setSelected(created);
        showToast('Note created', 'success');
      }
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to save note', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function togglePin(note: StudyNote) {
    try {
      const updated = await request<StudyNote>(`/notes/${note.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ pinned: !note.pinned }),
      });
      if (selected?.id === note.id) setSelected(updated);
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to update pin', 'error');
    }
  }

  async function deleteNote(note: StudyNote) {
    try {
      await request(`/notes/${note.id}`, { method: 'DELETE' });
      if (selected?.id === note.id) startNewNote();
      showToast('Note deleted', 'success');
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to delete note', 'error');
    }
  }

  const chosenSubject = subjects.find((s) => String(s.id) === subjectId);

  return (
    <>
      <header className="page-header">
        <div>
          <span className="eyebrow">Notebook</span>
          <h1>Study Notes</h1>
          <p>Write, organize, and preview Markdown study notes per subject and topic.</p>
        </div>
        <Button onClick={startNewNote}>
          <Plus size={16} />
          New note
        </Button>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 310px) minmax(0, 1fr)', gap: 20, alignItems: 'start' }}>
        <Card padded style={{ display: 'grid', gap: 12 }}>
          <div style={{ position: 'relative' }}>
            <Search
              size={14}
              style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
            />
            <input
              className="input"
              placeholder="Search notes..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              style={{ paddingLeft: 32 }}
            />
          </div>

          <select
            className="select"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label="Filter notes by subject"
          >
            <option value="">All subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          {!notes.length ? (
            <EmptyState
              icon={<FileText size={18} />}
              title="No notes yet"
              description="Create your first study note on the right."
            />
          ) : (
            <div style={{ display: 'grid', gap: 8, maxHeight: 460, overflowY: 'auto' }}>
              {notes.map((note) => (
                <div
                  key={note.id}
                  onClick={() => selectNote(note)}
                  style={{
                    padding: 10,
                    borderRadius: 'var(--radius-sm)',
                    border: `1px solid ${selected?.id === note.id ? 'var(--primary)' : 'var(--border)'}`,
                    background: selected?.id === note.id ? 'var(--primary-soft)' : 'var(--bg-app)',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <b style={{ fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {note.title}
                    </b>
                    <div style={{ display: 'flex', gap: 2 }} onClick={(e) => e.stopPropagation()}>
                      <Button variant="ghost" size="icon" onClick={() => togglePin(note)} title="Pin note">
                        <Pin size={13} color={note.pinned ? 'var(--primary)' : 'var(--text-muted)'} />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => deleteNote(note)} title="Delete note">
                        <Trash2 size={13} color="var(--text-muted)" />
                      </Button>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                    {note.subject && <Badge tone="neutral">{note.subject}</Badge>}
                    {Boolean(note.pinned) && <Badge tone="primary">Pinned</Badge>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card padded>
          <form onSubmit={saveNote} style={{ display: 'grid', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <span className="eyebrow">{selected ? 'Editing note' : 'New note'}</span>
              <Button variant="secondary" size="sm" onClick={() => setPreviewMode((p) => !p)}>
                {previewMode ? <Pencil size={14} /> : <Eye size={14} />}
                {previewMode ? 'Edit' : 'Preview'}
              </Button>
            </div>

            <input
              className="input"
              placeholder="Note title..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              style={{ fontSize: 16, fontWeight: 600 }}
              required
            />

            <div className="form-row">
              <select
                className="select"
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value);
                  setTopicId('');
                }}
                aria-label="Note subject"
              >
                <option value="">General / No subject</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                className="select"
                value={topicId}
                onChange={(e) => setTopicId(e.target.value)}
                aria-label="Note topic"
              >
                <option value="">All topics</option>
                {(chosenSubject?.topics || []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            {previewMode ? (
              <div
                style={{
                  minHeight: 260,
                  padding: 14,
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border)',
                  background: 'var(--bg-app)',
                }}
              >
                {content.trim() ? renderSimpleMarkdown(content) : <p style={{ color: 'var(--text-muted)' }}>Nothing to preview.</p>}
              </div>
            ) : (
              <textarea
                className="textarea"
                placeholder="Write your notes in Markdown (# Heading, - Bullet list)..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
                style={{ minHeight: 260, lineHeight: 1.6 }}
              />
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : selected ? 'Save changes' : 'Create note'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </>
  );
}
