import React, { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Download, KeyRound, Moon, ShieldCheck, Target, Upload, User as UserIcon } from 'lucide-react';
import { downloadFile, request } from '../api/client.ts';
import type { ThemePreference } from '../hooks/useTheme.ts';
import type { User } from '../types.ts';
import { Badge } from '../components/ui/Badge.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Card } from '../components/ui/Card.tsx';
import { useToast } from '../components/ui/Toast.tsx';

interface SettingsPageProps {
  user: User;
  onUserUpdated: (user: User) => void;
  themePreference: ThemePreference;
  onThemeChange: (pref: ThemePreference) => void;
}

export function SettingsPage({ user, onUserUpdated, themePreference, onThemeChange }: SettingsPageProps) {
  const { showToast } = useToast();
  const [profile, setProfile] = useState({ name: user.name, email: user.email });
  const [profileError, setProfileError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [passwordError, setPasswordError] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [dailyGoal, setDailyGoal] = useState(String(user.daily_goal_minutes ?? 90));
  const [goalError, setGoalError] = useState('');
  const [savingGoal, setSavingGoal] = useState(false);

  const [restoring, setRestoring] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const [importingCsv, setImportingCsv] = useState(false);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileError('');
    if (!profile.name.trim() || !/^\S+@\S+\.\S+$/.test(profile.email.trim())) {
      setProfileError('Please provide a valid name and email address.');
      return;
    }
    setSavingProfile(true);
    try {
      const data = await request<{ user: User }>('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ name: profile.name.trim(), email: profile.email.trim() }),
      });
      onUserUpdated(data.user);
      showToast('Profile updated', 'success');
    } catch (e) {
      setProfileError(e instanceof Error ? e.message : 'Unable to update profile');
    } finally {
      setSavingProfile(false);
    }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError('');
    if (!passwords.currentPassword) {
      setPasswordError('Enter your current password.');
      return;
    }
    if (passwords.newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters.');
      return;
    }
    if (passwords.newPassword !== passwords.confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      await request('/auth/password', {
        method: 'PATCH',
        body: JSON.stringify({
          currentPassword: passwords.currentPassword,
          newPassword: passwords.newPassword,
        }),
      });
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
      showToast('Password updated successfully', 'success');
    } catch (e) {
      setPasswordError(e instanceof Error ? e.message : 'Unable to update password');
    } finally {
      setSavingPassword(false);
    }
  }

  async function saveDailyGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGoalError('');
    const parsed = Number(dailyGoal);
    if (!Number.isInteger(parsed) || parsed < 15 || parsed > 720) {
      setGoalError('Daily goal must be between 15 and 720 minutes.');
      return;
    }
    setSavingGoal(true);
    try {
      const data = await request<{ dailyGoalMinutes: number }>('/auth/goal', {
        method: 'PATCH',
        body: JSON.stringify({ dailyGoalMinutes: parsed }),
      });
      onUserUpdated({ ...user, daily_goal_minutes: data.dailyGoalMinutes });
      showToast('Daily study goal updated', 'success');
    } catch (e) {
      setGoalError(e instanceof Error ? e.message : 'Unable to update daily goal');
    } finally {
      setSavingGoal(false);
    }
  }

  async function handleBackupDownload() {
    try {
      await downloadFile('/account/backup', 'learntrack-backup.json');
      showToast('Backup downloaded', 'success');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to download backup', 'error');
    }
  }

  async function handleRestoreFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setRestoring(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const summary = await request<{ importedSubjects: number; importedTopics: number; importedSessions: number }>(
        '/account/restore',
        { method: 'POST', body: JSON.stringify(parsed) },
      );
      showToast(
        `Restored ${summary.importedSubjects} subjects, ${summary.importedTopics} topics, ${summary.importedSessions} sessions`,
        'success',
      );
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Invalid backup file', 'error');
    } finally {
      setRestoring(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleCsvImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportingCsv(true);
    try {
      const text = await file.text();
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const dataLines = lines[0]?.toLowerCase().includes('subject') ? lines.slice(1) : lines;
      const rows = dataLines.map((line) => {
        const [subjectName = '', minutes = '', studiedOn = '', category = 'Practice', notes = ''] = line
          .split(',')
          .map((c) => c.trim().replace(/^"|"$/g, ''));
        return { subjectName, minutes: Number(minutes), studiedOn, category, notes };
      });
      const res = await request<{ imported: number; skipped: number }>('/sessions/import', {
        method: 'POST',
        body: JSON.stringify({ rows }),
      });
      showToast(`Imported ${res.imported} sessions (${res.skipped} skipped)`, 'success');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Unable to import CSV', 'error');
    } finally {
      setImportingCsv(false);
      if (csvInputRef.current) csvInputRef.current.value = '';
    }
  }

  return (
    <>
      <header className="page-header">
        <div>
          <span className="eyebrow">Account</span>
          <h1>Profile &amp; Settings</h1>
          <p>Manage your learner profile, email, and account security.</p>
        </div>
        <Badge tone="primary">
          <ShieldCheck size={13} />
          {user.role.toUpperCase()}
        </Badge>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20 }}>
        <Card padded>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
            <UserIcon size={18} color="var(--primary)" />
            <h2 style={{ fontSize: 18 }}>Profile Details</h2>
          </div>

          {profileError && <div className="alert alert-danger">{profileError}</div>}

          <form onSubmit={saveProfile} style={{ display: 'grid', gap: 14 }} noValidate>
            <div className="field">
              <label htmlFor="settings-name">Full name</label>
              <input
                id="settings-name"
                className="input"
                value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="settings-email">Email address</label>
              <input
                id="settings-email"
                className="input"
                type="email"
                value={profile.email}
                onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                required
              />
            </div>

            {user.created_at && (
              <small style={{ color: 'var(--text-muted)' }}>
                Member since {new Date(user.created_at).toLocaleDateString()}
              </small>
            )}

            <div>
              <Button type="submit" disabled={savingProfile}>
                {savingProfile ? 'Saving...' : 'Save profile'}
              </Button>
            </div>
          </form>
        </Card>

        <Card padded>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
            <KeyRound size={18} color="var(--primary)" />
            <h2 style={{ fontSize: 18 }}>Change Password</h2>
          </div>

          {passwordError && <div className="alert alert-danger">{passwordError}</div>}

          <form onSubmit={savePassword} style={{ display: 'grid', gap: 14 }} noValidate>
            <div className="field">
              <label htmlFor="settings-current-pw">Current password</label>
              <input
                id="settings-current-pw"
                className="input"
                type="password"
                value={passwords.currentPassword}
                onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="settings-new-pw">New password</label>
              <input
                id="settings-new-pw"
                className="input"
                type="password"
                minLength={8}
                placeholder="Minimum 8 characters"
                value={passwords.newPassword}
                onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="settings-confirm-pw">Confirm new password</label>
              <input
                id="settings-confirm-pw"
                className="input"
                type="password"
                minLength={8}
                value={passwords.confirmPassword}
                onChange={(e) => setPasswords({ ...passwords, confirmPassword: e.target.value })}
                required
              />
            </div>

            <div>
              <Button type="submit" disabled={savingPassword}>
                {savingPassword ? 'Updating...' : 'Update password'}
              </Button>
            </div>
          </form>
        </Card>

        <Card padded>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
            <Target size={18} color="var(--primary)" />
            <h2 style={{ fontSize: 18 }}>Daily Study Goal</h2>
          </div>

          {goalError && <div className="alert alert-danger">{goalError}</div>}

          <form onSubmit={saveDailyGoal} style={{ display: 'grid', gap: 14 }} noValidate>
            <div className="field">
              <label htmlFor="settings-daily-goal">Daily target (minutes)</label>
              <input
                id="settings-daily-goal"
                className="input"
                type="number"
                min={15}
                max={720}
                step={15}
                value={dailyGoal}
                onChange={(e) => setDailyGoal(e.target.value)}
                required
              />
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {[60, 90, 120, 180].map((preset) => (
                <Button
                  key={preset}
                  variant="secondary"
                  size="sm"
                  onClick={() => setDailyGoal(String(preset))}
                >
                  {preset}m
                </Button>
              ))}
            </div>

            <div>
              <Button type="submit" disabled={savingGoal}>
                {savingGoal ? 'Saving...' : 'Save daily goal'}
              </Button>
            </div>
          </form>
        </Card>

        <Card padded>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <Download size={18} color="var(--primary)" />
            <h2 style={{ fontSize: 18 }}>Data Backup &amp; Restore</h2>
          </div>
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginBottom: 16 }}>
            Export your entire curriculum, milestones, resources, and study sessions as JSON, or import an earlier backup.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <Button variant="secondary" onClick={handleBackupDownload}>
              <Download size={15} />
              Download Backup
            </Button>
            <Button
              variant="secondary"
              disabled={restoring}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={15} />
              {restoring ? 'Restoring...' : 'Import Backup'}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleRestoreFile}
              style={{ display: 'none' }}
            />
            <Button
              variant="secondary"
              disabled={importingCsv}
              onClick={() => csvInputRef.current?.click()}
            >
              <Upload size={15} />
              {importingCsv ? 'Importing...' : 'Import Sessions CSV'}
            </Button>
            <input
              ref={csvInputRef}
              type="file"
              accept="text/csv,.csv"
              onChange={handleCsvImport}
              style={{ display: 'none' }}
            />
          </div>
          <small style={{ display: 'block', color: 'var(--text-muted)', marginTop: 10, fontSize: 11.5 }}>
            CSV columns: Subject, Minutes, Date (YYYY-MM-DD), Category (optional), Notes (optional)
          </small>
        </Card>
        <Card padded>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <Moon size={18} color="var(--primary)" />
            <h2 style={{ fontSize: 18 }}>Appearance</h2>
          </div>
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginBottom: 16 }}>
            Choose your preferred color theme across the workspace.
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            {(['light', 'dark', 'system'] as ThemePreference[]).map((mode) => (
              <Button
                key={mode}
                variant={themePreference === mode ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => onThemeChange(mode)}
              >
                {mode.charAt(0).toUpperCase() + mode.slice(1)}
              </Button>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
