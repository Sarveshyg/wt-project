import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  FileText,
  History,
  Keyboard,
  LayoutDashboard,
  LineChart,
  LogOut,
  Moon,
  Search,
  Settings,
  Users,
} from 'lucide-react';
import type { AppView } from '../types.ts';
import { Modal } from './ui/Modal.tsx';

interface CommandItem {
  id: string;
  label: string;
  hint: string;
  icon: typeof LayoutDashboard;
  action: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (view: AppView) => void;
  onToggleTheme: () => void;
  onOpenShortcuts: () => void;
  onLogout: () => void;
}

export function CommandPalette({
  open,
  onClose,
  onNavigate,
  onToggleTheme,
  onOpenShortcuts,
  onLogout,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const commands: CommandItem[] = useMemo(
    () => [
      { id: 'overview', label: 'Go to Overview', hint: 'Dashboard', icon: LayoutDashboard, action: () => onNavigate('overview') },
      { id: 'planner', label: 'Go to Weekly Planner', hint: 'Schedule', icon: CalendarDays, action: () => onNavigate('planner') },
      { id: 'subjects', label: 'Go to My Subjects', hint: 'Curriculum', icon: BookOpen, action: () => onNavigate('subjects') },
      { id: 'notes', label: 'Go to Study Notes', hint: 'Notebook', icon: FileText, action: () => onNavigate('notes') },
      { id: 'groups', label: 'Go to Study Groups', hint: 'Cohorts', icon: Users, action: () => onNavigate('groups') },
      { id: 'history', label: 'Go to Study History', hint: 'Sessions', icon: History, action: () => onNavigate('history') },
      { id: 'insights', label: 'Go to Insights', hint: 'Analytics', icon: LineChart, action: () => onNavigate('insights') },
      { id: 'settings', label: 'Go to Settings', hint: 'Account', icon: Settings, action: () => onNavigate('settings') },
      { id: 'theme', label: 'Toggle Light / Dark Theme', hint: 'Appearance', icon: Moon, action: onToggleTheme },
      { id: 'shortcuts', label: 'View Keyboard Shortcuts', hint: 'Help', icon: Keyboard, action: onOpenShortcuts },
      { id: 'logout', label: 'Sign Out', hint: 'Session', icon: LogOut, action: onLogout },
    ],
    [onNavigate, onToggleTheme, onOpenShortcuts, onLogout],
  );

  const filtered = commands.filter(
    (cmd) =>
      !query.trim() ||
      cmd.label.toLowerCase().includes(query.toLowerCase()) ||
      cmd.hint.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <Modal open={open} title="Command Palette" onClose={onClose}>
      <div style={{ display: 'grid', gap: 12 }}>
        <div style={{ position: 'relative' }}>
          <Search
            size={15}
            style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
          />
          <input
            className="input"
            autoFocus
            placeholder="Type a command or page name..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && filtered[0]) {
                filtered[0].action();
                onClose();
              }
            }}
            style={{ paddingLeft: 34 }}
          />
        </div>

        <div style={{ display: 'grid', gap: 4, maxHeight: 280, overflowY: 'auto' }}>
          {filtered.map((cmd) => {
            const Icon = cmd.icon;
            return (
              <button
                key={cmd.id}
                type="button"
                onClick={() => {
                  cmd.action();
                  onClose();
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  border: 0,
                  background: 'var(--bg-app)',
                  color: 'var(--text-primary)',
                  textAlign: 'left',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5, fontWeight: 500 }}>
                  <Icon size={16} color="var(--primary)" />
                  {cmd.label}
                </span>
                <small style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>{cmd.hint}</small>
              </button>
            );
          })}
          {!filtered.length && (
            <p style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 13, padding: 14 }}>
              No matching commands.
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}
