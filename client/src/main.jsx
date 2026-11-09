import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import StudyTimer from './timer.jsx';
import './styles.css';

const API = 'http://localhost:4000/api';
const formatHours = (minutes) => `${(Number(minutes || 0) / 60).toFixed(1)}h`;

async function request(path, options = {}) {
  const token = localStorage.getItem('learntrack_token');
  const response = await fetch(`${API}${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || 'Request failed');
  return body;
}

function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  async function submit(event) { event.preventDefault(); setError(''); try { const data = await request(`/auth/${mode}`, { method: 'POST', body: JSON.stringify(form) }); localStorage.setItem('learntrack_token', data.token); onAuthenticated(data.user); } catch (e) { setError(e.message); } }
  return <div className="auth-page"><div className="auth-card"><div className="brand"><span className="brand-mark">L</span><span>LearnTrack</span></div><span className="eyebrow">Personalized learning</span><h1>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1><p>{mode === 'login' ? 'Sign in to continue your progress.' : 'Start building better learning habits.'}</p>{error && <div className="alert">{error}</div>}<form onSubmit={submit}>{mode === 'register' && <label>Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>}<label>Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></label><label>Password<input type="password" minLength="8" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /></label><button type="submit">{mode === 'login' ? 'Sign in' : 'Create account'}</button></form><button className="link-button auth-toggle" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>{mode === 'login' ? 'Need an account? Register' : 'Already have an account? Sign in'}</button></div></div>;
}

function Stat({ label, value, hint }) { return <article className="stat"><span>{label}</span><strong>{value}</strong><small>{hint}</small></article>; }

function SessionForm({ subjects, onSaved, durationMinutes }) {
  const [form, setForm] = useState({ subjectId: '', topicId: '', minutes: '', studiedOn: new Date().toISOString().slice(0, 10), notes: '' });
  const [error, setError] = useState('');
  const selected = subjects.filter((row) => String(row.id) === String(form.subjectId));
  useEffect(() => { if (durationMinutes) setForm((current) => ({ ...current, minutes: String(durationMinutes) })); }, [durationMinutes]);
  const update = (event) => setForm({ ...form, [event.target.name]: event.target.value });
  async function submit(event) { event.preventDefault(); setError(''); if (!event.currentTarget.checkValidity()) { setError('Please complete the required fields with valid values.'); event.currentTarget.reportValidity(); return; } try { await request('/sessions', { method: 'POST', body: JSON.stringify(form) }); setForm({ ...form, minutes: '', notes: '' }); onSaved(); } catch (e) { setError(e.message); } }
  return <form className="session-form" onSubmit={submit} noValidate><div className="form-heading"><div><span className="eyebrow">Log activity</span><h2>Record a study session</h2></div><span className="plus">+</span></div>{error && <div className="form-error" role="alert">{error}</div>}<label>Subject<select name="subjectId" value={form.subjectId} onChange={update} required><option value="">Choose subject</option>{[...new Map(subjects.map((s) => [s.id, s])).values()].map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>Topic<select name="topicId" value={form.topicId} onChange={update}><option value="">General study</option>{selected.map((s) => s.topicId && <option key={s.topicId} value={s.topicId}>{s.topic}</option>)}</select></label><div className="form-row"><label>Minutes<input name="minutes" type="number" min="1" max="1440" value={form.minutes} onChange={update} required /></label><label>Date<input name="studiedOn" type="date" min="2020-01-01" max={new Date().toISOString().slice(0, 10)} value={form.studiedOn} onChange={update} required /></label></div><label>Notes <textarea name="notes" value={form.notes} onChange={update} maxLength="500" placeholder="What did you learn?" /></label><button type="submit">Save session</button></form>;
}

function Dashboard({ user, onLogout }) {
  const [data, setData] = useState({ summary: {}, subjects: [], recent: [] });
  const [error, setError] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(null);
  const load = () => request('/dashboard').then(setData).catch((e) => setError(e.message));
  useEffect(load, []);
  const { summary, subjects, recent } = data;
  return <div className="app"><aside><div className="brand"><span className="brand-mark">L</span><span>LearnTrack</span></div><nav><a className="active">◈ Overview</a><a>▣ My subjects</a><a>◷ Study history</a><a>⌁ Insights</a></nav><div className="side-footer"><span className="avatar">{user.name.slice(0, 2).toUpperCase()}</span><div><b>{user.name}</b><small>{user.email}</small></div><button className="logout" onClick={onLogout}>↪</button></div></aside><main><header><div><span className="eyebrow">Learning overview</span><h1>Good morning, {user.name.split(' ')[0]} <span>✦</span></h1><p>Small consistent steps make remarkable progress.</p></div><button className="outline" onClick={onLogout}>Sign out</button></header>{error && <div className="alert">{error}</div>}<section className="stats"><Stat label="Total study time" value={formatHours(summary.totalMinutes)} hint="Across all subjects" /><Stat label="Study sessions" value={summary.sessions || 0} hint="Keep the streak going" /><Stat label="Average session" value={`${summary.avgSession || 0}m`} hint="Per study session" /><Stat label="Weekly goal" value="68%" hint="12.4h of 18h target" /></section><div className="content-grid"><section><div className="section-title"><div><span className="eyebrow">Your curriculum</span><h2>Subject progress</h2></div><button className="link-button">View all →</button></div><div className="subject-grid">{subjects.map((subject) => <article className="subject-card" key={subject.id}><div className="subject-top"><span className="subject-dot" style={{ background: subject.color }} /><b>{subject.name}</b><span className="menu">•••</span></div><div className="progress-label"><span>{subject.mastery}% mastery</span><span>{formatHours(subject.minutes)}</span></div><div className="progress"><i style={{ width: `${subject.mastery}%`, background: subject.color }} /></div><small>{subject.minutes ? 'You are building momentum' : 'Ready for your first session'}</small></article>)}</div><div className="section-title recent-title"><div><span className="eyebrow">Activity log</span><h2>Recent sessions</h2></div></div><div className="table-wrap"><table><thead><tr><th>Subject / topic</th><th>Date</th><th>Duration</th><th>Notes</th></tr></thead><tbody>{recent.map((item) => <tr key={item.id}><td><b>{item.subject}</b><small>{item.topic || 'General study'}</small></td><td>{new Date(item.studied_on).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</td><td>{item.minutes} min</td><td>{item.notes || '—'}</td></tr>)}{!recent.length && <tr><td colSpan="4" className="empty">No sessions yet. Log your first one!</td></tr>}</tbody></table></div></section><div className="tools-panel"><StudyTimer onUseDuration={setDurationMinutes} /><SessionForm subjects={subjects} onSaved={load} durationMinutes={durationMinutes} /></div></div></main></div>;
}

function App() { const [user, setUser] = useState(null); const [checking, setChecking] = useState(true); useEffect(() => { if (!localStorage.getItem('learntrack_token')) return setChecking(false); request('/auth/me').then(({ user: current }) => setUser(current)).catch(() => localStorage.removeItem('learntrack_token')).finally(() => setChecking(false)); }, []); if (checking) return <div className="loading">Loading your workspace…</div>; if (!user) return <AuthScreen onAuthenticated={setUser} />; return <Dashboard user={user} onLogout={() => { localStorage.removeItem('learntrack_token'); setUser(null); }} />; }
createRoot(document.getElementById('root')).render(<App />);
