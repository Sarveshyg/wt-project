import React, { useEffect, useState, type FormEvent } from 'react';
import { CheckSquare, ExternalLink, Link2, Plus, Square, Trash2 } from 'lucide-react';
import { request } from '../api/client.ts';
import type { ResourceKind, SubjectDetails, SubjectMilestone, SubjectWithTopics } from '../types.ts';
import { Badge } from './ui/Badge.tsx';
import { Button } from './ui/Button.tsx';
import { Modal } from './ui/Modal.tsx';
import { useToast } from './ui/Toast.tsx';

interface SubjectWorkspaceModalProps {
  open: boolean;
  subject: SubjectWithTopics | null;
  onClose: () => void;
}

export function SubjectWorkspaceModal({ open, subject, onClose }: SubjectWorkspaceModalProps) {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'milestones' | 'resources'>('milestones');
  const [details, setDetails] = useState<SubjectDetails>({ milestones: [], resources: [] });
  const [loading, setLoading] = useState(false);

  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [milestoneDue, setMilestoneDue] = useState('');

  const [resTitle, setResTitle] = useState('');
  const [resUrl, setResUrl] = useState('');
  const [resKind, setResKind] = useState<ResourceKind>('article');

  async function loadDetails(subjectId: number) {
    setLoading(true);
    try {
      const data = await request<SubjectDetails>(`/subjects/${subjectId}/details`);
      setDetails(data);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to load subject workspace', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open && subject) {
      setTab('milestones');
      setMilestoneTitle('');
      setMilestoneDue('');
      setResTitle('');
      setResUrl('');
      loadDetails(subject.id);
    }
  }, [open, subject]);

  async function addMilestone(event: FormEvent) {
    event.preventDefault();
    if (!subject || !milestoneTitle.trim()) return;
    try {
      await request(`/subjects/${subject.id}/milestones`, {
        method: 'POST',
        body: JSON.stringify({ title: milestoneTitle.trim(), dueDate: milestoneDue || null }),
      });
      setMilestoneTitle('');
      setMilestoneDue('');
      showToast('Milestone added', 'success');
      loadDetails(subject.id);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to add milestone', 'error');
    }
  }

  async function toggleMilestone(item: SubjectMilestone) {
    if (!subject) return;
    try {
      await request(`/milestones/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: !item.completed }),
      });
      loadDetails(subject.id);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to update milestone', 'error');
    }
  }

  async function deleteMilestone(id: number) {
    if (!subject) return;
    try {
      await request(`/milestones/${id}`, { method: 'DELETE' });
      loadDetails(subject.id);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to delete milestone', 'error');
    }
  }

  async function addResource(event: FormEvent) {
    event.preventDefault();
    if (!subject || !resTitle.trim() || !resUrl.trim()) return;
    try {
      await request(`/subjects/${subject.id}/resources`, {
        method: 'POST',
        body: JSON.stringify({ title: resTitle.trim(), url: resUrl.trim(), kind: resKind }),
      });
      setResTitle('');
      setResUrl('');
      showToast('Resource saved', 'success');
      loadDetails(subject.id);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to add resource', 'error');
    }
  }

  async function deleteResource(id: number) {
    if (!subject) return;
    try {
      await request(`/resources/${id}`, { method: 'DELETE' });
      loadDetails(subject.id);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to delete resource', 'error');
    }
  }

  return (
    <Modal open={open} title={subject ? `${subject.name} · Workspace` : 'Subject Workspace'} onClose={onClose}>
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <Button variant={tab === 'milestones' ? 'primary' : 'secondary'} size="sm" onClick={() => setTab('milestones')}>
          <CheckSquare size={14} />
          Milestones ({details.milestones.length})
        </Button>
        <Button variant={tab === 'resources' ? 'primary' : 'secondary'} size="sm" onClick={() => setTab('resources')}>
          <Link2 size={14} />
          Resources ({details.resources.length})
        </Button>
      </div>

      {tab === 'milestones' ? (
        <div style={{ display: 'grid', gap: 12 }}>
          <form onSubmit={addMilestone} style={{ display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                placeholder="e.g. Complete Ch. 3 & Lab 2"
                value={milestoneTitle}
                onChange={(e) => setMilestoneTitle(e.target.value)}
                required
              />
              <input
                className="input"
                type="date"
                value={milestoneDue}
                onChange={(e) => setMilestoneDue(e.target.value)}
                style={{ width: 145 }}
                aria-label="Due date"
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button type="submit" size="sm">
                <Plus size={14} />
                Add milestone
              </Button>
            </div>
          </form>

          {loading ? (
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Loading milestones...</p>
          ) : !details.milestones.length ? (
            <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '12px 0' }}>
              No milestones yet. Add syllabus checkpoints above.
            </p>
          ) : (
            <div style={{ display: 'grid', gap: 8, maxHeight: 240, overflowY: 'auto' }}>
              {details.milestones.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '8px 10px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-app)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => toggleMilestone(item)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      background: 'transparent',
                      border: 0,
                      padding: 0,
                      textAlign: 'left',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {item.completed ? (
                      <CheckSquare size={16} color="var(--success)" />
                    ) : (
                      <Square size={16} color="var(--text-muted)" />
                    )}
                    <span style={{ fontSize: 13, textDecoration: item.completed ? 'line-through' : 'none' }}>
                      {item.title}
                    </span>
                  </button>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {item.dueDate && <Badge tone="neutral">{String(item.dueDate).slice(0, 10)}</Badge>}
                    <Button variant="ghost" size="icon" onClick={() => deleteMilestone(item.id)} aria-label="Delete milestone">
                      <Trash2 size={14} color="var(--text-muted)" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          <form onSubmit={addResource} style={{ display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                placeholder="Resource title (e.g. MDN Docs)"
                value={resTitle}
                onChange={(e) => setResTitle(e.target.value)}
                required
              />
              <select
                className="select"
                value={resKind}
                onChange={(e) => setResKind(e.target.value as ResourceKind)}
                style={{ width: 120 }}
              >
                <option value="article">Article</option>
                <option value="video">Video</option>
                <option value="docs">Docs</option>
                <option value="book">Book</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                type="url"
                placeholder="https://..."
                value={resUrl}
                onChange={(e) => setResUrl(e.target.value)}
                required
              />
              <Button type="submit" size="sm">
                <Plus size={14} />
                Save
              </Button>
            </div>
          </form>

          {loading ? (
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Loading resources...</p>
          ) : !details.resources.length ? (
            <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '12px 0' }}>
              No resources saved yet. Bookmark helpful videos, docs, or articles.
            </p>
          ) : (
            <div style={{ display: 'grid', gap: 8, maxHeight: 240, overflowY: 'auto' }}>
              {details.resources.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '8px 10px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-app)',
                  }}
                >
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, color: 'var(--primary)', fontSize: 13, fontWeight: 500 }}
                  >
                    <ExternalLink size={14} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</span>
                  </a>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <Badge tone="neutral">{item.kind}</Badge>
                    <Button variant="ghost" size="icon" onClick={() => deleteResource(item.id)} aria-label="Delete resource">
                      <Trash2 size={14} color="var(--text-muted)" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
