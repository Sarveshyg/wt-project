import React, { useEffect, useState, type FormEvent } from 'react';
import { request } from '../api/client.ts';
import type { SubjectWithTopics } from '../types.ts';
import { Button } from './ui/Button.tsx';
import { Modal } from './ui/Modal.tsx';
import { useToast } from './ui/Toast.tsx';

const COLOR_PRESETS = ['#2563eb', '#7c3aed', '#059669', '#d97706', '#dc2626', '#0891b2', '#db2777', '#4f46e5'];

interface SubjectModalProps {
  open: boolean;
  subject?: SubjectWithTopics | null;
  onClose: () => void;
  onSaved: () => void;
}

export function SubjectModal({ open, subject, onClose, onSaved }: SubjectModalProps) {
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [color, setColor] = useState('#2563eb');
  const [targetHours, setTargetHours] = useState('20');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setName(subject?.name || '');
      setColor(subject?.color || '#2563eb');
      setTargetHours(String(subject?.targetHours ?? 20));
      setError('');
    }
  }, [open, subject]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const parsedHours = Number(targetHours);
    if (!name.trim()) {
      setError('Subject name is required.');
      return;
    }
    if (!Number.isFinite(parsedHours) || parsedHours < 0) {
      setError('Target hours must be 0 or greater.');
      return;
    }

    setSaving(true);
    try {
      if (subject) {
        await request(`/subjects/${subject.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ name: name.trim(), color, targetHours: parsedHours }),
        });
        showToast('Subject updated', 'success');
      } else {
        await request('/subjects', {
          method: 'POST',
          body: JSON.stringify({ name: name.trim(), color, targetHours: parsedHours }),
        });
        showToast('Subject created', 'success');
      }
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save subject');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} title={subject ? 'Edit subject' : 'Add new subject'} onClose={onClose}>
      {error && <div className="alert alert-danger">{error}</div>}
      <form id="subject-modal-form" onSubmit={submit} style={{ display: 'grid', gap: 16 }} noValidate>
        <div className="field">
          <label htmlFor="subject-name">Subject name</label>
          <input
            id="subject-name"
            className="input"
            placeholder="e.g. Operating Systems"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="subject-target">Target study hours</label>
          <input
            id="subject-target"
            className="input"
            type="number"
            min={0}
            step="0.5"
            value={targetHours}
            onChange={(e) => setTargetHours(e.target.value)}
            required
          />
        </div>

        <div className="field">
          <label>Color tag</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            {COLOR_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setColor(preset)}
                aria-label={`Select color ${preset}`}
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: '9999px',
                  background: preset,
                  border: color.toLowerCase() === preset ? '3px solid var(--text-primary)' : '2px solid transparent',
                }}
              />
            ))}
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              aria-label="Custom color"
              style={{ width: 34, height: 30, padding: 0, border: 0, background: 'transparent', cursor: 'pointer' }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving...' : subject ? 'Save changes' : 'Create subject'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
