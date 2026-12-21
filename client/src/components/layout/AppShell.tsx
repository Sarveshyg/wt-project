import React, { useState, type ReactNode } from 'react';
import {
  BookOpen,
  CalendarDays,
  Command,
  FileText,
  History,
  LayoutDashboard,
  LineChart,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sun,
  Users,
  X,
} from 'lucide-react';
import type { AppView, User } from '../../types.ts';
import { Button } from '../ui/Button.tsx';

interface AppShellProps {
  user: User;
  activeView: AppView;
  resolvedTheme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenCommandPalette: () => void;
  onNavigate: (view: AppView) => void;
  onLogout: () => void;
  children: ReactNode;
}

const NAV_ITEMS: { id: AppView; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'planner', label: 'Planner', icon: CalendarDays },
  { id: 'subjects', label: 'My subjects', icon: BookOpen },
  { id: 'notes', label: 'Study notes', icon: FileText },
  { id: 'groups', label: 'Study groups', icon: Users },
  { id: 'history', label: 'Study history', icon: History },
  { id: 'insights', label: 'Insights', icon: LineChart },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AppShell({
  user,
  activeView,
  resolvedTheme,
  onToggleTheme,
  onOpenCommandPalette,
  onNavigate,
  onLogout,
  children,
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  function selectView(view: AppView) {
    onNavigate(view);
    setDrawerOpen(false);
  }

  return (
    <div className="app-shell">
      <div className="mobile-topbar">
        <div className="brand">
          <span className="brand-mark">L</span>
          <span>LearnTrack</span>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setDrawerOpen((open) => !open)}
          aria-label={drawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
        >
          {drawerOpen ? <X size={20} /> : <Menu size={20} />}
        </Button>
      </div>

      <div
        className={`sidebar-overlay ${drawerOpen ? 'open' : ''}`}
        onClick={() => setDrawerOpen(false)}
        aria-hidden="true"
      />

      <aside className={`sidebar ${drawerOpen ? 'open' : ''}`}>
        <div className="brand">
          <span className="brand-mark">L</span>
          <span>LearnTrack</span>
        </div>

        <nav className="nav-list" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${activeView === item.id ? 'active' : ''}`}
                onClick={() => selectView(item.id)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div style={{ marginTop: 'auto', paddingTop: 12, display: 'flex', gap: 6 }}>
          <Button
            variant="secondary"
            size="sm"
            onClick={onOpenCommandPalette}
            style={{ flex: 1, justifyContent: 'space-between' }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Command size={13} />
              Quick jump
            </span>
            <small style={{ color: 'var(--text-muted)', fontSize: 11 }}>Ctrl K</small>
          </Button>
          <Button
            variant="secondary"
            size="icon"
            onClick={onToggleTheme}
            title={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label="Toggle theme"
          >
            {resolvedTheme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </Button>
        </div>

        <div className="sidebar-footer" style={{ marginTop: 12 }}>
          <span className="avatar">{user.name.slice(0, 2).toUpperCase()}</span>
          <div className="sidebar-user">
            <b>{user.name}</b>
            <small>{user.email}</small>
          </div>
          <Button variant="ghost" size="icon" onClick={onLogout} title="Sign out" aria-label="Sign out">
            <LogOut size={17} />
          </Button>
        </div>
      </aside>

      <main className="main-content">{children}</main>
    </div>
  );
}
