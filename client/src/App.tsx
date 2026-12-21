import React, { useEffect, useState } from 'react';
import { clearToken, getToken, request, setUnauthorizedHandler } from './api/client.ts';
import type { AppView, User } from './types.ts';
import { useTheme } from './hooks/useTheme.ts';
import { AppShell } from './components/layout/AppShell.tsx';
import { CommandPalette } from './components/CommandPalette.tsx';
import { ShortcutsModal } from './components/ShortcutsModal.tsx';
import { ToastProvider } from './components/ui/Toast.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { OverviewPage } from './pages/OverviewPage.tsx';
import { PlannerPage } from './pages/PlannerPage.tsx';
import { SubjectsPage } from './pages/SubjectsPage.tsx';
import { NotesPage } from './pages/NotesPage.tsx';
import { GroupsPage } from './pages/GroupsPage.tsx';
import { HistoryPage } from './pages/HistoryPage.tsx';
import { InsightsPage } from './pages/InsightsPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';

function AppContent() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [view, setView] = useState<AppView>('overview');
  const [sessionNotice, setSessionNotice] = useState('');
  const [preselectedSubjectId, setPreselectedSubjectId] = useState<number | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const { preference, resolved, setPreference, toggleTheme } = useTheme();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }
      const target = event.target as HTMLElement | null;
      const isInput = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
      if (!isInput && event.key === '?') {
        event.preventDefault();
        setShortcutsOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearToken();
      setUser(null);
      setSessionNotice('Your session expired. Please sign in again.');
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    if (!getToken()) {
      setChecking(false);
      return;
    }
    request<{ user: User }>('/auth/me')
      .then(({ user: current }) => setUser(current))
      .catch(() => clearToken())
      .finally(() => setChecking(false));
  }, []);

  function logout() {
    clearToken();
    setUser(null);
    setView('overview');
  }

  if (checking) {
    return <div className="loading-screen">Loading your workspace…</div>;
  }

  if (!user) {
    return (
      <AuthPage
        sessionNotice={sessionNotice}
        onAuthenticated={(authenticatedUser) => {
          setSessionNotice('');
          setUser(authenticatedUser);
        }}
      />
    );
  }

  return (
    <>
      <AppShell
        user={user}
        activeView={view}
        resolvedTheme={resolved}
        onToggleTheme={toggleTheme}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onNavigate={setView}
        onLogout={logout}
      >
        {view === 'overview' && (
          <OverviewPage
            user={user}
            preselectedSubjectId={preselectedSubjectId}
            onNavigate={setView}
            onLogout={logout}
          />
        )}
        {view === 'planner' && (
          <PlannerPage
            onStartPlannedSession={(subjectId) => {
              setPreselectedSubjectId(subjectId);
              setView('overview');
            }}
          />
        )}
        {view === 'subjects' && (
          <SubjectsPage
            onLogSessionForSubject={(subjectId) => {
              setPreselectedSubjectId(subjectId);
              setView('overview');
            }}
          />
        )}
        {view === 'notes' && <NotesPage />}
        {view === 'groups' && <GroupsPage />}
        {view === 'history' && <HistoryPage />}
        {view === 'insights' && <InsightsPage />}
        {view === 'settings' && (
          <SettingsPage
            user={user}
            onUserUpdated={setUser}
            themePreference={preference}
            onThemeChange={setPreference}
          />
        )}
      </AppShell>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigate={setView}
        onToggleTheme={toggleTheme}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onLogout={logout}
      />

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AppContent />
    </ToastProvider>
  );
}
