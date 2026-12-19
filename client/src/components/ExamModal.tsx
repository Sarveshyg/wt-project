import React, { useEffect, useState, type FormEvent } from 'react';
import { request } from '../api/client.ts';
import type { SubjectWithTopics } from '../types.ts';
import { Button } from './ui/Button.tsx';
import { Modal } from './ui/Modal.tsx';
import { useToast } from './ui/Toast.tsx';

interface ExamModalProps {
  open: boolean;
  subjects: SubjectWithTopics[];
  onClose: () => void;
  onSaved: () => void;
}

export function ExamModal({ open, subjects, onClose, onSaved }: ExamModalProps) {
  const { showToast } = useToast();
  const activeSubjects = subjects.filter((s) => !s.isArchived);
  const [subjectId, setSubjectId] = useState('');
  const [title, setTitle] = useState('');
  const [examDate, setExamDate] = useState('');
  const [weightPercent, setWeightPercent] = useState('40');
  const [targetScore, setTargetScore] = useState('85');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setSubjectId(activeSubjects[0] ? String(activeSubjects[0].id) : '');
      setTitle('');
      setExamDate(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
      setWeightPercent('40');
      setTargetScore('85');
      setError('');
    }
  }, [open]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const weight = Number(weightPercent);
    const target = Number(targetScore);
    if (!subjectId || !title.trim() || !examDate || weight < 1 || weight > 100 || target < 1 || target > 100) {
      setError('Provide a subject, title, date, weight (1-100%), and target score (1-100%).');
      return;
    }

    setSaving(true);
    try {
      await request('/exams', {
        method: 'POST',
        body: JSON.stringify({
          subjectId: Number(subjectId),
          title: title.trim(),
          examDate,
          weightPercent: weight,
          targetScore: target,
        }),
      });
      showToast('Exam scheduled', 'success');
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to schedule exam');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} title="Add Exam / Deadline" onClose={onClose}>
      {error && <div className="alert alert-danger">{error}</div>}
      <form onSubmit={submit} style={{ display: 'grid', gap: 14 }} noValidate>
        <div className="field">
          <label htmlFor="exam-subject">Subject</label>
          <select id="exam-subject" className="select" value={subjectId} onChange={(e) => setSubjectId(e.target.value)} required>
            <option value="">Choose subject</option>
            {activeSubjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="exam-title">Exam / Assessment title</label>
          <input
            id="exam-title"
            className="input"
            placeholder="e.g. Mid-Semester Exam"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="exam-date">Exam date</label>
            <input
              id="exam-date"
              className="input"
              type="date"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="exam-weight">Weight (%)</label>
            <input
              id="exam-weight"
              className="input"
              type="number"
              min={1}
              max={100}
              value={weightPercent}
              onChange={(e) => setWeightPercent(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="exam-target">Target score (%)</label>
          <input
            id="exam-target"
            className="input"
            type="number"
            min={1}
            max={100}
            value={targetScore}
            onChange={(e) => setTargetScore(e.target.value)}
            required
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Schedule exam'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
