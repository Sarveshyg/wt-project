import React, { useEffect, useState, type FormEvent } from 'react';
import { Copy, Eye, EyeOff, LogOut, Plus, Trophy, UserPlus, Users } from 'lucide-react';
import { request } from '../api/client.ts';
import type { GroupLeaderboardEntry, StudyGroup } from '../types.ts';
import { Badge } from '../components/ui/Badge.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Card } from '../components/ui/Card.tsx';
import { EmptyState } from '../components/ui/EmptyState.tsx';
import { useToast } from '../components/ui/Toast.tsx';

export function GroupsPage() {
  const { showToast } = useToast();
  const [groups, setGroups] = useState<StudyGroup[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<StudyGroup | null>(null);
  const [leaderboard, setLeaderboard] = useState<GroupLeaderboardEntry[]>([]);

  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [inviteCode, setInviteCode] = useState('');

  async function loadGroups() {
    try {
      const data = await request<StudyGroup[]>('/groups');
      setGroups(data);
      if (data.length && (!selectedGroup || !data.some((g) => g.id === selectedGroup.id))) {
        setSelectedGroup(data[0]);
      } else if (!data.length) {
        setSelectedGroup(null);
        setLeaderboard([]);
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to load study groups', 'error');
    }
  }

  async function loadLeaderboard(groupId: number) {
    try {
      const rows = await request<GroupLeaderboardEntry[]>(`/groups/${groupId}/leaderboard`);
      setLeaderboard(rows);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to load leaderboard', 'error');
    }
  }

  useEffect(() => {
    loadGroups();
  }, []);

  useEffect(() => {
    if (selectedGroup) loadLeaderboard(selectedGroup.id);
  }, [selectedGroup?.id]);

  async function createGroup(event: FormEvent) {
    event.preventDefault();
    if (!newGroupName.trim()) return;
    try {
      const created = await request<StudyGroup>('/groups', {
        method: 'POST',
        body: JSON.stringify({ name: newGroupName.trim(), description: newGroupDesc.trim() }),
      });
      setNewGroupName('');
      setNewGroupDesc('');
      showToast(`Created group "${created.name}"`, 'success');
      await loadGroups();
      setSelectedGroup(created);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to create group', 'error');
    }
  }

  async function joinGroup(event: FormEvent) {
    event.preventDefault();
    if (!inviteCode.trim()) return;
    try {
      await request('/groups/join', {
        method: 'POST',
        body: JSON.stringify({ inviteCode: inviteCode.trim() }),
      });
      setInviteCode('');
      showToast('Joined study group', 'success');
      loadGroups();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Invalid invite code', 'error');
    }
  }

  async function togglePrivacy(group: StudyGroup) {
    try {
      const res = await request<{ shareStats: boolean }>(`/groups/${group.id}/privacy`, {
        method: 'PATCH',
        body: JSON.stringify({ shareStats: !group.shareStats }),
      });
      showToast(res.shareStats ? 'Weekly hours visible to group' : 'Stats hidden on leaderboard', 'info');
      await loadGroups();
      if (selectedGroup?.id === group.id) {
        setSelectedGroup({ ...group, shareStats: res.shareStats });
        loadLeaderboard(group.id);
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to update privacy', 'error');
    }
  }

  async function leaveGroup(group: StudyGroup) {
    try {
      await request(`/groups/${group.id}/leave`, { method: 'DELETE' });
      showToast(group.isOwner ? `Deleted "${group.name}"` : `Left "${group.name}"`, 'success');
      loadGroups();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to leave group', 'error');
    }
  }

  function copyInvite(code: string) {
    navigator.clipboard?.writeText(code).catch(() => {});
    showToast(`Copied invite code: ${code}`, 'info');
  }

  return (
    <>
      <header className="page-header">
        <div>
          <span className="eyebrow">Collaboration</span>
          <h1>Study Groups</h1>
          <p>Join peer cohorts via invite code and stay accountable on opt-in weekly leaderboards.</p>
        </div>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16, marginBottom: 22 }}>
        <Card padded>
          <h2 style={{ fontSize: 16, marginBottom: 12 }}>Create a Study Group</h2>
          <form onSubmit={createGroup} style={{ display: 'grid', gap: 10 }}>
            <input
              className="input"
              placeholder="Group name (e.g. CS3215 Finals Prep)"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              required
            />
            <input
              className="input"
              placeholder="Description (optional)"
              value={newGroupDesc}
              onChange={(e) => setNewGroupDesc(e.target.value)}
            />
            <Button type="submit" size="sm">
              <Plus size={14} />
              Create group
            </Button>
          </form>
        </Card>

        <Card padded>
          <h2 style={{ fontSize: 16, marginBottom: 12 }}>Join via Invite Code</h2>
          <form onSubmit={joinGroup} style={{ display: 'grid', gap: 10 }}>
            <input
              className="input"
              placeholder="Enter 8-character invite code..."
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              required
            />
            <Button type="submit" variant="secondary" size="sm">
              <UserPlus size={14} />
              Join group
            </Button>
          </form>
        </Card>
      </div>

      {!groups.length ? (
        <Card padded>
          <EmptyState
            icon={<Users size={20} />}
            title="No study groups yet"
            description="Create a study group or join one with an invite code above."
          />
        </Card>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20, alignItems: 'start' }}>
          <div style={{ display: 'grid', gap: 12 }}>
            {groups.map((group) => (
              <Card
                key={group.id}
                padded
                style={{
                  borderColor: selectedGroup?.id === group.id ? 'var(--primary)' : undefined,
                  cursor: 'pointer',
                }}
                onClick={() => setSelectedGroup(group)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div>
                    <b style={{ fontSize: 15 }}>{group.name}</b>
                    {group.description && (
                      <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>{group.description}</p>
                    )}
                  </div>
                  <Badge tone="neutral">{group.memberCount} members</Badge>
                </div>

                <div
                  style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 14 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <Button variant="secondary" size="sm" onClick={() => copyInvite(group.inviteCode)}>
                    <Copy size={13} />
                    {group.inviteCode}
                  </Button>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => togglePrivacy(group)}
                      title={group.shareStats ? 'Hide my hours' : 'Share my hours'}
                    >
                      {group.shareStats ? <Eye size={15} color="var(--primary)" /> : <EyeOff size={15} color="var(--text-muted)" />}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => leaveGroup(group)}
                      title={group.isOwner ? 'Delete group' : 'Leave group'}
                    >
                      <LogOut size={15} color="var(--danger)" />
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {selectedGroup && (
            <Card padded>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                <Trophy size={18} color="#f59e0b" />
                <h2 style={{ fontSize: 17 }}>{selectedGroup.name} · 7-Day Leaderboard</h2>
              </div>

              <div style={{ display: 'grid', gap: 8 }}>
                {leaderboard.map((entry, idx) => (
                  <div
                    key={entry.userId}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-app)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <Badge tone={idx === 0 && entry.shareStats ? 'warning' : 'neutral'}>#{idx + 1}</Badge>
                      <b style={{ fontSize: 13.5 }}>{entry.name}</b>
                    </div>
                    <span className="tabular-nums" style={{ fontSize: 13, fontWeight: 600, color: entry.shareStats ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                      {entry.shareStats ? `${entry.weekHours?.toFixed(1)}h` : 'Private'}
                    </span>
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
