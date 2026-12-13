import React, { useEffect, useState, type FormEvent } from 'react';
import { request } from '../api/client.ts';
import type { SessionCategory, StudySession, SubjectWithTopics } from '../types.ts';
import { Button } from './ui/Button.tsx';
import { Modal } from './ui/Modal.tsx';
import { useToast } from './ui/Toast.tsx';

const CATEGORIES: SessionCategory[] = ['Lecture', 'Practice', 'Revision', 'Project', 'Reading'];

interface SessionModalProps {
  open: boolean;
  session: StudySession | null;
  subjects: SubjectWithTopics[];
  onClose: () => void;
  onSaved: () => void;
}

export function SessionModal({ open, session, subjects, onClose, onSaved }: SessionModalProps) {
  const { showToast } = useToast();
  const [subjectId, setSubjectId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [minutes, setMinutes] = useState('');
  const [category, setCategory] = useState<SessionCategory>('Practice');
  const [focusRating, setFocusRating] = useState<number>(4);
  const [studiedOn, setStudiedOn] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && session) {
      setSubjectId(String(session.subject_id));
      setTopicId(session.topic_id ? String(session.topic_id) : '');
      setMinutes(String(session.minutes));
      setCategory(session.category || 'Practice');
      setFocusRating(session.focus_rating ?? 4);
      setStudiedOn(new Date(session.studied_on).toISOString().slice(0, 10));
      setNotes(session.notes || '');
      setError('');
    }
  }, [open, session]);

  const selectedSubject = subjects.find((s) => String(s.id) === subjectId);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    setError('');
    const parsedMinutes = Number(minutes);
    if (!subjectId || !Number.isInteger(parsedMinutes) || parsedMinutes < 1 || parsedMinutes > 1440 || !studiedOn) {
      setError('Please provide a valid subject, duration (1–1440 min), and date.');
      return;
    }

    setSaving(true);
    try {
      await request(`/sessions/${session.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          subjectId: Number(subjectId),
          topicId: topicId ? Number(topicId) : null,
          minutes: parsedMinutes,
          category,
          focusRating,
          studiedOn,
          notes,
        }),
      });
      showToast('Session updated', 'success');
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to update session');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} title="Edit study session" onClose={onClose}>
      {error && <div className="alert alert-danger">{error}</div>}
      <form onSubmit={submit} style={{ display: 'grid', gap: 14 }} noValidate>
        <div className="field">
          <label htmlFor="edit-session-subject">Subject</label>
          <select
            id="edit-session-subject"
            className="select"
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setTopicId('');
            }}
            required
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="edit-session-topic">Topic</label>
          <select
            id="edit-session-topic"
            className="select"
            value={topicId}
            onChange={(e) => setTopicId(e.target.value)}
          >
            <option value="">General study</option>
            {(selectedSubject?.topics || []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="edit-session-minutes">Minutes</label>
            <input
              id="edit-session-minutes"
              className="input"
              type="number"
              min={1}
              max={1440}
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="edit-session-date">Date</label>
            <input
              id="edit-session-date"
              className="input"
              type="date"
              min="2020-01-01"
              max={new Date().toISOString().slice(0, 10)}
              value={studiedOn}
              onChange={(e) => setStudiedOn(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="edit-session-category">Study type</label>
            <select
              id="edit-session-category"
              className="select"
              value={category}
              onChange={(e) => setCategory(e.target.value as SessionCategory)}
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="edit-session-focus">Focus rating (1–5)</label>
            <input
              id="edit-session-focus"
              className="input"
              type="number"
              min={1}
              max={5}
              value={focusRating}
              onChange={(e) => setFocusRating(Number(e.target.value))}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="edit-session-notes">Notes</label>
          <textarea
            id="edit-session-notes"
            className="textarea"
            maxLength={500}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Save changes'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
