import React, { useEffect, useState, type FormEvent } from 'react';
import { request } from '../api/client.ts';
import type { SubjectWithTopics } from '../types.ts';
import { Button } from './ui/Button.tsx';
import { Modal } from './ui/Modal.tsx';
import { useToast } from './ui/Toast.tsx';

interface PlanModalProps {
  open: boolean;
  defaultDate: string;
  subjects: SubjectWithTopics[];
  onClose: () => void;
  onSaved: () => void;
}

export function PlanModal({ open, defaultDate, subjects, onClose, onSaved }: PlanModalProps) {
  const { showToast } = useToast();
  const [subjectId, setSubjectId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [plannedDate, setPlannedDate] = useState(defaultDate);
  const [plannedMinutes, setPlannedMinutes] = useState('45');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setSubjectId(subjects[0] ? String(subjects[0].id) : '');
      setTopicId('');
      setPlannedDate(defaultDate);
      setPlannedMinutes('45');
      setNotes('');
      setError('');
    }
  }, [open, defaultDate, subjects]);

  const selectedSubject = subjects.find((s) => String(s.id) === subjectId);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const parsedMinutes = Number(plannedMinutes);
    if (!subjectId || !plannedDate || !Number.isInteger(parsedMinutes) || parsedMinutes < 5 || parsedMinutes > 600) {
      setError('Select a subject, valid date, and duration between 5 and 600 minutes.');
      return;
    }

    setSaving(true);
    try {
      await request('/planner', {
        method: 'POST',
        body: JSON.stringify({
          subjectId: Number(subjectId),
          topicId: topicId ? Number(topicId) : null,
          plannedDate,
          plannedMinutes: parsedMinutes,
          notes: notes.trim(),
        }),
      });
      showToast('Study block scheduled', 'success');
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to schedule study block');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} title="Schedule study block" onClose={onClose}>
      {error && <div className="alert alert-danger">{error}</div>}
      <form onSubmit={submit} style={{ display: 'grid', gap: 14 }} noValidate>
        <div className="field">
          <label htmlFor="plan-subject">Subject</label>
          <select
            id="plan-subject"
            className="select"
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setTopicId('');
            }}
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
          <label htmlFor="plan-topic">Topic (optional)</label>
          <select id="plan-topic" className="select" value={topicId} onChange={(e) => setTopicId(e.target.value)}>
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
            <label htmlFor="plan-date">Date</label>
            <input
              id="plan-date"
              className="input"
              type="date"
              value={plannedDate}
              onChange={(e) => setPlannedDate(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="plan-minutes">Duration (min)</label>
            <input
              id="plan-minutes"
              className="input"
              type="number"
              min={5}
              max={600}
              step={5}
              value={plannedMinutes}
              onChange={(e) => setPlannedMinutes(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="plan-notes">Focus goal / notes</label>
          <input
            id="plan-notes"
            className="input"
            maxLength={300}
            placeholder="e.g. Finish chapter 4 exercises"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? 'Scheduling...' : 'Add to schedule'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
