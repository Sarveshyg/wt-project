import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

const API = 'http://localhost:4000/api';
const formatHours = (minutes) => `${(Number(minutes || 0) / 60).toFixed(1)}h`;

function Stat({ label, value, hint }) { return <article className="stat"><span>{label}</span><strong>{value}</strong><small>{hint}</small></article>; }

function SessionForm({ subjects, onSaved }) {
  const [form, setForm] = useState({ subjectId: '', topicId: '', minutes: '', studiedOn: new Date().toISOString().slice(0, 10), notes: '' });
  const selected = subjects.filter((row) => String(row.id) === String(form.subjectId));
  const update = (event) => setForm({ ...form, [event.target.name]: event.target.value });
  async function submit(event) {
    event.preventDefault();
    const response = await fetch(`${API}/sessions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
    if (!response.ok) return alert('Please choose a subject and enter valid study minutes.');
    setForm({ ...form, minutes: '', notes: '' }); onSaved();
  }
  return <form className="session-form" onSubmit={submit}>
    <div className="form-heading"><div><span className="eyebrow">Log activity</span><h2>Record a study session</h2></div><span className="plus">+</span></div>
    <label>Subject<select name="subjectId" value={form.subjectId} onChange={update} required><option value="">Choose subject</option>{[...new Map(subjects.map((s) => [s.id, s])).values()].map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    <label>Topic<select name="topicId" value={form.topicId} onChange={update}><option value="">General study</option>{selected.map((s) => s.topicId && <option key={s.topicId} value={s.topicId}>{s.topic}</option>)}</select></label>
    <div className="form-row"><label>Minutes<input name="minutes" type="number" min="1" value={form.minutes} onChange={update} required /></label><label>Date<input name="studiedOn" type="date" value={form.studiedOn} onChange={update} required /></label></div>
    <label>Notes <textarea name="notes" value={form.notes} onChange={update} placeholder="What did you learn?" /></label><button type="submit">Save session</button>
  </form>;
}

function App() {
  const [data, setData] = useState({ summary: {}, subjects: [], recent: [] });
  const [error, setError] = useState('');
  const load = () => fetch(`${API}/dashboard`).then((r) => r.ok ? r.json() : Promise.reject()).then(setData).catch(() => setError('API unavailable. Start the server and refresh.'));
  useEffect(load, []);
  const { summary, subjects, recent } = data;
  return <div className="app"><aside><div className="brand"><span className="brand-mark">L</span><span>LearnTrack</span></div><nav><a className="active">◈ Overview</a><a>▣ My subjects</a><a>◷ Study history</a><a>⌁ Insights</a></nav><div className="side-footer"><span className="avatar">DL</span><div><b>Demo Learner</b><small>Student account</small></div><span>⋮</span></div></aside>
    <main><header><div><span className="eyebrow">Thursday, 22 October 2026</span><h1>Good morning, Learner <span>✦</span></h1><p>Small consistent steps make remarkable progress.</p></div><button className="outline">Export report ↗</button></header>
      {error && <div className="alert">{error}</div>}<section className="stats"><Stat label="Total study time" value={formatHours(summary.totalMinutes)} hint="Across all subjects" /><Stat label="Study sessions" value={summary.sessions || 0} hint="Keep the streak going" /><Stat label="Average session" value={`${summary.avgSession || 0}m`} hint="Per study session" /><Stat label="Weekly goal" value="68%" hint="12.4h of 18h target" /></section>
      <div className="content-grid"><section><div className="section-title"><div><span className="eyebrow">Your curriculum</span><h2>Subject progress</h2></div><button className="link-button">View all →</button></div><div className="subject-grid">{subjects.map((subject) => <article className="subject-card" key={subject.id}><div className="subject-top"><span className="subject-dot" style={{ background: subject.color }} /><b>{subject.name}</b><span className="menu">•••</span></div><div className="progress-label"><span>{subject.mastery}% mastery</span><span>{formatHours(subject.minutes)}</span></div><div className="progress"><i style={{ width: `${subject.mastery}%`, background: subject.color }} /></div><small>{subject.minutes ? 'You are building momentum' : 'Ready for your first session'}</small></article>)}</div><div className="section-title recent-title"><div><span className="eyebrow">Activity log</span><h2>Recent sessions</h2></div></div><div className="table-wrap"><table><thead><tr><th>Subject / topic</th><th>Date</th><th>Duration</th><th>Notes</th></tr></thead><tbody>{recent.map((item) => <tr key={item.id}><td><b>{item.subject}</b><small>{item.topic || 'General study'}</small></td><td>{new Date(item.studied_on).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</td><td>{item.minutes} min</td><td>{item.notes || '—'}</td></tr>)}{!recent.length && <tr><td colSpan="4" className="empty">No sessions yet. Log your first one!</td></tr>}</tbody></table></div></section><SessionForm subjects={subjects} onSaved={load} /></div>
    </main></div>;
}
createRoot(document.getElementById('root')).render(<App />);
