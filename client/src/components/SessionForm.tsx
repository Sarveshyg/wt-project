import React, { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { request } from '../api/client.ts';
import type { SessionCategory, SubjectWithTopics } from '../types.ts';
import { Button } from './ui/Button.tsx';
import { useToast } from './ui/Toast.tsx';

const CATEGORIES: SessionCategory[] = ['Lecture', 'Practice', 'Revision', 'Project', 'Reading'];

interface SessionFormProps {
  subjects: SubjectWithTopics[];
  onSaved: () => void;
  durationMinutes: number | null;
  preselectedSubjectId?: number | null;
}

export function SessionForm({ subjects, onSaved, durationMinutes, preselectedSubjectId }: SessionFormProps) {
  const { showToast } = useToast();
  const [form, setForm] = useState({
    subjectId: '',
    topicId: '',
    minutes: '',
    category: 'Practice' as SessionCategory,
    focusRating: 4,
    studiedOn: new Date().toISOString().slice(0, 10),
    notes: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectedSubject = subjects.find((row) => String(row.id) === String(form.subjectId));

  useEffect(() => {
    if (durationMinutes) {
      setForm((current) => ({ ...current, minutes: String(durationMinutes) }));
    }
  }, [durationMinutes]);

  useEffect(() => {
    if (preselectedSubjectId) {
      setForm((current) => ({ ...current, subjectId: String(preselectedSubjectId), topicId: '' }));
    }
  }, [preselectedSubjectId]);

  const update = (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = event.target;
    setForm((current) => ({
      ...current,
      [name]: value,
      ...(name === 'subjectId' ? { topicId: '' } : {}),
    }));
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (!event.currentTarget.checkValidity()) {
      setError('Please complete the required fields with valid values.');
      event.currentTarget.reportValidity();
      return;
    }
    setSubmitting(true);
    try {
      await request('/sessions', { method: 'POST', body: JSON.stringify(form) });
      setForm((current) => ({ ...current, minutes: '', notes: '' }));
      showToast('Study session saved', 'success');
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save session');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="session-form" onSubmit={submit} noValidate>
      <div className="form-heading">
        <div>
          <span className="eyebrow">Log activity</span>
          <h2>Record a study session</h2>
        </div>
        <Plus size={22} color="#60a5fa" />
      </div>

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      <div className="field">
        <label htmlFor="session-subject">Subject</label>
        <select
          id="session-subject"
          className="select"
          name="subjectId"
          value={form.subjectId}
          onChange={update}
          required
        >
          <option value="">Choose subject</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="session-topic">Topic</label>
        <select id="session-topic" className="select" name="topicId" value={form.topicId} onChange={update}>
          <option value="">General study</option>
          {(selectedSubject?.topics || []).map((topic) => (
            <option key={topic.id} value={topic.id}>
              {topic.name}
            </option>
          ))}
        </select>
      </div>

      <div className="form-row">
        <div className="field">
          <label htmlFor="session-minutes">Minutes</label>
          <input
            id="session-minutes"
            className="input"
            name="minutes"
            type="number"
            min={1}
            max={1440}
            value={form.minutes}
            onChange={update}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="session-date">Date</label>
          <input
            id="session-date"
            className="input"
            name="studiedOn"
            type="date"
            min="2020-01-01"
            max={new Date().toISOString().slice(0, 10)}
            value={form.studiedOn}
            onChange={update}
            required
          />
        </div>
      </div>

      <div className="form-row">
        <div className="field">
          <label htmlFor="session-category">Study type</label>
          <select id="session-category" className="select" name="category" value={form.category} onChange={update}>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Focus rating</label>
          <div style={{ display: 'flex', gap: 4, marginTop: 2 }}>
            {[1, 2, 3, 4, 5].map((rating) => (
              <button
                key={rating}
                type="button"
                onClick={() => setForm((current) => ({ ...current, focusRating: rating }))}
                style={{
                  flex: 1,
                  padding: '8px 0',
                  borderRadius: 6,
                  border: '1px solid var(--border)',
                  background: form.focusRating >= rating ? 'var(--primary-soft)' : 'var(--bg-surface)',
                  color: form.focusRating >= rating ? 'var(--primary)' : 'var(--text-muted)',
                  fontWeight: 700,
                  fontSize: 12,
                }}
              >
                {rating}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="field">
        <label htmlFor="session-notes">Notes</label>
        <textarea
          id="session-notes"
          className="textarea"
          name="notes"
          value={form.notes}
          onChange={update}
          maxLength={500}
          placeholder="What did you learn?"
        />
      </div>

      <Button type="submit" className="submit-btn" disabled={submitting}>
        {submitting ? 'Saving...' : 'Save session'}
      </Button>
    </form>
  );
}
