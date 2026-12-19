import React, { useEffect, useState } from 'react';
import { Check, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { Button } from './ui/Button.tsx';
import { useToast } from './ui/Toast.tsx';

type TimerMode = 'stopwatch' | 'pomodoro';

interface PersistedTimerState {
  mode: TimerMode;
  presetMinutes: number;
  accumulatedMs: number;
  startedAt: number | null;
}

const STORAGE_KEY = 'learntrack_timer_v1';
const PRESETS_KEY = 'learntrack_timer_presets_v1';
const DEFAULT_PRESETS = [25, 50, 5];

function loadPresets(): number[] {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    if (!raw) return DEFAULT_PRESETS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length === 3 && parsed.every((n) => Number.isInteger(n) && n >= 1 && n <= 180)) {
      return parsed;
    }
  } catch {
    // Ignore storage errors.
  }
  return DEFAULT_PRESETS;
}

function loadTimerState(): PersistedTimerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { mode: 'stopwatch', presetMinutes: 25, accumulatedMs: 0, startedAt: null };
    const parsed = JSON.parse(raw) as Partial<PersistedTimerState>;
    return {
      mode: parsed.mode === 'pomodoro' ? 'pomodoro' : 'stopwatch',
      presetMinutes: typeof parsed.presetMinutes === 'number' && parsed.presetMinutes > 0 ? parsed.presetMinutes : 25,
      accumulatedMs: typeof parsed.accumulatedMs === 'number' && parsed.accumulatedMs >= 0 ? parsed.accumulatedMs : 0,
      startedAt: typeof parsed.startedAt === 'number' ? parsed.startedAt : null,
    };
  } catch {
    return { mode: 'stopwatch', presetMinutes: 25, accumulatedMs: 0, startedAt: null };
  }
}

function displayTime(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60)
    .toString()
    .padStart(2, '0');
  const seconds = (totalSeconds % 60).toString().padStart(2, '0');
  return hours > 0 ? `${hours}:${minutes}:${seconds}` : `${minutes}:${seconds}`;
}

function playCompletionChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // Audio playback may be blocked if no user gesture occurred recently.
  }
}

interface StudyTimerProps {
  onUseDuration: (minutes: number) => void;
}

export function StudyTimer({ onUseDuration }: StudyTimerProps) {
  const { showToast } = useToast();
  const [state, setState] = useState<PersistedTimerState>(loadTimerState);
  const [presets, setPresets] = useState<number[]>(loadPresets);
  const [editingPresets, setEditingPresets] = useState(false);
  const [breakReady, setBreakReady] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const running = state.startedAt !== null;
  const elapsedMs = state.accumulatedMs + (state.startedAt ? Math.max(0, now - state.startedAt) : 0);
  const elapsedSeconds = Math.floor(elapsedMs / 1000);
  const targetSeconds = state.presetMinutes * 60;
  const remainingSeconds = Math.max(0, targetSeconds - elapsedSeconds);
  const shownSeconds = state.mode === 'pomodoro' ? remainingSeconds : elapsedSeconds;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors.
    }
  }, [state]);

  useEffect(() => {
    if (!running) {
      document.title = 'LearnTrack';
      return undefined;
    }
    const id = setInterval(() => {
      const currentNow = Date.now();
      setNow(currentNow);
    }, 250);
    return () => {
      clearInterval(id);
      document.title = 'LearnTrack';
    };
  }, [running]);

  useEffect(() => {
    if (running) {
      document.title = `${displayTime(shownSeconds)} · LearnTrack`;
    }
  }, [running, shownSeconds]);

  useEffect(() => {
    if (running && state.mode === 'pomodoro' && remainingSeconds === 0) {
      setState((prev) => ({
        ...prev,
        accumulatedMs: targetSeconds * 1000,
        startedAt: null,
      }));
      if (state.presetMinutes !== presets[2]) {
        setBreakReady(true);
      }
      playCompletionChime();
      showToast(`${state.presetMinutes}-minute timer complete!`, 'success');
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('LearnTrack Focus Timer', {
          body: `${state.presetMinutes}-minute focus block complete!`,
        });
      }
    }
  }, [running, state.mode, state.presetMinutes, remainingSeconds, targetSeconds, presets, showToast]);

  function startBreak() {
    const breakMins = presets[2] || 5;
    const currentNow = Date.now();
    setNow(currentNow);
    setBreakReady(false);
    setState({ mode: 'pomodoro', presetMinutes: breakMins, accumulatedMs: 0, startedAt: currentNow });
  }

  function saveCustomPreset(index: number, value: number) {
    const clamped = Math.min(180, Math.max(1, Math.round(value || 5)));
    const next = presets.map((p, i) => (i === index ? clamped : p));
    setPresets(next);
    try {
      localStorage.setItem(PRESETS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors.
    }
  }

  function toggleRun() {
    if (!running && state.mode === 'pomodoro' && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
    const currentNow = Date.now();
    setNow(currentNow);
    setState((prev) => {
      if (prev.startedAt !== null) {
        return {
          ...prev,
          accumulatedMs: prev.accumulatedMs + Math.max(0, currentNow - prev.startedAt),
          startedAt: null,
        };
      }
      if (prev.mode === 'pomodoro' && prev.accumulatedMs >= prev.presetMinutes * 60_000) {
        return { ...prev, accumulatedMs: 0, startedAt: currentNow };
      }
      return { ...prev, startedAt: currentNow };
    });
  }

  function reset() {
    setState((prev) => ({ ...prev, accumulatedMs: 0, startedAt: null }));
  }

  function switchMode(mode: TimerMode) {
    setState((prev) => ({ ...prev, mode, accumulatedMs: 0, startedAt: null }));
  }

  function selectPreset(minutes: number) {
    setState((prev) => ({ ...prev, mode: 'pomodoro', presetMinutes: minutes, accumulatedMs: 0, startedAt: null }));
  }

  function useDuration() {
    const minutes = Math.max(1, Math.ceil(elapsedSeconds / 60));
    onUseDuration(minutes);
    setState((prev) => ({
      ...prev,
      accumulatedMs: prev.accumulatedMs + (prev.startedAt ? Math.max(0, Date.now() - prev.startedAt) : 0),
      startedAt: null,
    }));
  }

  return (
    <section className="timer-card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <span className="eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <Timer size={12} />
          Focus timer
        </span>
        <div style={{ display: 'flex', gap: 4 }}>
          <button
            type="button"
            onClick={() => switchMode('stopwatch')}
            style={{
              border: 0,
              borderRadius: 6,
              padding: '3px 8px',
              fontSize: 11.5,
              fontWeight: 600,
              background: state.mode === 'stopwatch' ? 'var(--primary)' : 'rgba(255,255,255,0.7)',
              color: state.mode === 'stopwatch' ? '#fff' : 'var(--text-secondary)',
            }}
          >
            Stopwatch
          </button>
          <button
            type="button"
            onClick={() => switchMode('pomodoro')}
            style={{
              border: 0,
              borderRadius: 6,
              padding: '3px 8px',
              fontSize: 11.5,
              fontWeight: 600,
              background: state.mode === 'pomodoro' ? 'var(--primary)' : 'rgba(255,255,255,0.7)',
              color: state.mode === 'pomodoro' ? '#fff' : 'var(--text-secondary)',
            }}
          >
            Countdown
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <h2 className="tabular-nums" style={{ margin: 0 }}>
          {displayTime(shownSeconds)}
        </h2>
        <div className="timer-actions">
          <Button size="sm" onClick={toggleRun}>
            {running ? <Pause size={14} /> : <Play size={14} />}
            {running ? 'Pause' : 'Start'}
          </Button>
          <Button variant="secondary" size="sm" onClick={reset} aria-label="Reset timer">
            <RotateCcw size={14} />
          </Button>
          <Button
            size="sm"
            style={{ background: '#0f766e' }}
            onClick={useDuration}
            disabled={elapsedSeconds === 0}
          >
            <Check size={14} />
            Use
          </Button>
        </div>
      </div>

      {state.mode === 'pomodoro' && (
        <div style={{ display: 'grid', gap: 8 }}>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            {presets.map((preset, idx) => (
              <button
                key={`${idx}-${preset}`}
                type="button"
                onClick={() => {
                  setBreakReady(false);
                  selectPreset(preset);
                }}
                style={{
                  flex: 1,
                  border: '1px solid var(--primary-border)',
                  borderRadius: 6,
                  padding: '4px 6px',
                  fontSize: 11.5,
                  fontWeight: 600,
                  background: state.presetMinutes === preset ? '#dbeafe' : 'rgba(255,255,255,0.75)',
                  color: 'var(--primary-hover)',
                }}
              >
                {idx === 2 ? `${preset}m Break` : `${preset}m`}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setEditingPresets((e) => !e)}
              style={{
                border: '1px solid var(--border)',
                borderRadius: 6,
                padding: '4px 7px',
                fontSize: 11,
                fontWeight: 600,
                background: 'var(--bg-surface)',
                color: 'var(--text-secondary)',
              }}
            >
              {editingPresets ? 'Done' : 'Edit'}
            </button>
          </div>

          {editingPresets && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
              {presets.map((preset, idx) => (
                <input
                  key={idx}
                  type="number"
                  min={1}
                  max={180}
                  value={preset}
                  onChange={(e) => saveCustomPreset(idx, Number(e.target.value))}
                  aria-label={`Preset ${idx + 1} minutes`}
                  className="input"
                  style={{ padding: '4px 6px', fontSize: 12 }}
                />
              ))}
            </div>
          )}

          {breakReady && (
            <Button size="sm" variant="secondary" onClick={startBreak}>
              Start {presets[2] || 5}m Break
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
