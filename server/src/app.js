import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { pool } from './db.js';
import { assertAuthConfig, createToken, hashPassword, verifyPassword } from './auth.js';
import { requireAuth } from './middleware/auth.js';
import { validateSession } from './validation.js';
import { buildAnalyticsReport, normalizeRange, writeAnalyticsExport } from './analytics.js';

export function createApp({ database = pool } = {}) {
  assertAuthConfig();
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
  app.use(express.json({ limit: '100kb' }));
  app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false }));

  app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'learning-tracker-api' }));

  app.post('/api/auth/register', async (req, res, next) => {
    try {
      const { name, email, password } = req.body;
      if (!name?.trim() || !/^\S+@\S+\.\S+$/.test(email || '') || typeof password !== 'string' || password.length < 8) return res.status(400).json({ error: 'Name, valid email, and password of at least 8 characters are required' });
      const normalizedEmail = email.trim().toLowerCase();
      const [[existing]] = await database.query('SELECT id FROM users WHERE email=?', [normalizedEmail]);
      if (existing) return res.status(409).json({ error: 'An account with this email already exists' });
      const [result] = await database.query('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)', [name.trim(), normalizedEmail, await hashPassword(password)]);
      const user = { id: result.insertId, name: name.trim(), email: normalizedEmail, role: 'student' };
      res.status(201).json({ user, token: createToken(user) });
    } catch (error) { next(error); }
  });

  app.post('/api/auth/login', async (req, res, next) => {
    try {
      const normalizedEmail = String(req.body.email || '').trim().toLowerCase();
      const [[user]] = await database.query('SELECT id, name, email, role, password_hash FROM users WHERE email=?', [normalizedEmail]);
      if (!user || !(await verifyPassword(String(req.body.password || ''), user.password_hash))) return res.status(401).json({ error: 'Invalid email or password' });
      const safeUser = { id: user.id, name: user.name, email: user.email, role: user.role };
      res.json({ user: safeUser, token: createToken(safeUser) });
    } catch (error) { next(error); }
  });

  app.get('/api/auth/me', requireAuth, async (req, res, next) => {
    try { const [[user]] = await database.query('SELECT id, name, email, role, created_at FROM users WHERE id=?', [req.user.sub]); if (!user) return res.status(404).json({ error: 'User not found' }); res.json({ user }); }
    catch (error) { next(error); }
  });

  app.get('/api/dashboard', requireAuth, async (req, res, next) => {
    try {
      const userId = req.user.sub;
      const [subjects] = await database.query(`SELECT s.*, COALESCE(SUM(ss.minutes), 0) minutes, ROUND(COALESCE(AVG(t.mastery), 0)) mastery FROM subjects s LEFT JOIN study_sessions ss ON ss.subject_id=s.id AND ss.user_id=? LEFT JOIN topics t ON t.subject_id=s.id GROUP BY s.id ORDER BY s.id`, [userId]);
      const [[summary]] = await database.query(`SELECT COALESCE(SUM(minutes),0) totalMinutes, COUNT(*) sessions, COALESCE(ROUND(AVG(minutes)),0) avgSession FROM study_sessions WHERE user_id=?`, [userId]);
      const [recent] = await database.query(`SELECT ss.*, s.name subject, t.name topic FROM study_sessions ss JOIN subjects s ON s.id=ss.subject_id LEFT JOIN topics t ON t.id=ss.topic_id WHERE ss.user_id=? ORDER BY studied_on DESC, ss.id DESC LIMIT 8`, [userId]);
      res.json({ summary, subjects, recent });
    } catch (error) { next(error); }
  });

  app.get('/api/subjects', requireAuth, async (_req, res, next) => {
    try { const [rows] = await database.query('SELECT s.id, s.name, s.color, t.id topicId, t.name topic, t.mastery FROM subjects s LEFT JOIN topics t ON t.subject_id=s.id ORDER BY s.id, t.id'); res.json(rows); }
    catch (error) { next(error); }
  });

  app.post('/api/subjects', requireAuth, async (req, res, next) => {
    try {
      const { name, color = '#2563eb', targetHours = 20 } = req.body;
      if (!String(name || '').trim() || !/^#[0-9a-f]{6}$/i.test(color) || !Number.isFinite(Number(targetHours)) || Number(targetHours) < 0) return res.status(400).json({ error: 'name, six-digit color, and non-negative targetHours are required' });
      const [result] = await database.query('INSERT INTO subjects (name, color, target_hours) VALUES (?, ?, ?)', [String(name).trim(), color, targetHours]);
      const [[subject]] = await database.query('SELECT id, name, color, target_hours targetHours FROM subjects WHERE id=?', [result.insertId]);
      res.status(201).json(subject);
    } catch (error) { next(error); }
  });

  app.patch('/api/subjects/:id', requireAuth, async (req, res, next) => {
    try {
      const updates = [];
      const values = [];
      if (req.body.name !== undefined) { if (!String(req.body.name).trim()) return res.status(400).json({ error: 'name cannot be empty' }); updates.push('name=?'); values.push(String(req.body.name).trim()); }
      if (req.body.color !== undefined) { if (!/^#[0-9a-f]{6}$/i.test(req.body.color)) return res.status(400).json({ error: 'color must be a six-digit hex value' }); updates.push('color=?'); values.push(req.body.color); }
      if (req.body.targetHours !== undefined) { if (!Number.isFinite(Number(req.body.targetHours)) || Number(req.body.targetHours) < 0) return res.status(400).json({ error: 'targetHours must be non-negative' }); updates.push('target_hours=?'); values.push(req.body.targetHours); }
      if (!updates.length) return res.status(400).json({ error: 'at least one subject field is required' });
      values.push(req.params.id);
      const [result] = await database.query(`UPDATE subjects SET ${updates.join(', ')} WHERE id=?`, values);
      if (!result.affectedRows) return res.status(404).json({ error: 'Subject not found' });
      const [[subject]] = await database.query('SELECT id, name, color, target_hours targetHours FROM subjects WHERE id=?', [req.params.id]);
      res.json(subject);
    } catch (error) { next(error); }
  });

  app.delete('/api/subjects/:id', requireAuth, async (req, res, next) => {
    try { const [result] = await database.query('DELETE FROM subjects WHERE id=?', [req.params.id]); if (!result.affectedRows) return res.status(404).json({ error: 'Subject not found' }); res.status(204).end(); }
    catch (error) { next(error); }
  });

  app.get('/api/sessions/recent', requireAuth, async (req, res, next) => {
    try {
      const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit || '10', 10) || 10));
      const [rows] = await database.query(`SELECT ss.*, s.name subject, t.name topic FROM study_sessions ss JOIN subjects s ON s.id=ss.subject_id LEFT JOIN topics t ON t.id=ss.topic_id WHERE ss.user_id=? ORDER BY studied_on DESC, ss.id DESC LIMIT ${limit}`, [req.user.sub]);
      res.json(rows);
    } catch (error) { next(error); }
  });

  app.post('/api/sessions', requireAuth, async (req, res, next) => {
    try {
      const { subjectId, topicId = null, minutes, notes = '', studiedOn } = req.body;
      const validation = validateSession({ subjectId, minutes, studiedOn });
      if (!validation.valid) return res.status(400).json({ error: validation.message });
      const [result] = await database.query('INSERT INTO study_sessions (user_id, subject_id, topic_id, minutes, notes, studied_on) VALUES (?, ?, ?, ?, ?, ?)', [req.user.sub, subjectId, topicId || null, minutes, String(notes).slice(0, 500), studiedOn]);
      const [[session]] = await database.query('SELECT * FROM study_sessions WHERE id=?', [result.insertId]);
      res.status(201).json(session);
    } catch (error) { next(error); }
  });

  app.get('/api/analytics/summary', requireAuth, async (req, res, next) => {
    try { res.json(await buildAnalyticsReport(database, req.user.sub, req.query.range || 'all')); }
    catch (error) { if (error.message.startsWith('range must be')) return res.status(400).json({ error: error.message }); next(error); }
  });

  app.get('/api/analytics/export', requireAuth, async (req, res, next) => {
    try {
      const format = String(req.query.format || 'json').toLowerCase();
      if (!['csv', 'json'].includes(format)) return res.status(400).json({ error: 'format must be csv or json' });
      const report = await buildAnalyticsReport(database, req.user.sub, req.query.range || 'all');
      const file = await writeAnalyticsExport(report, req.user.sub, format);
      res.download(file.filePath, file.fileName, (error) => { if (error && !res.headersSent) next(error); });
    } catch (error) { if (error.message.startsWith('range must be')) return res.status(400).json({ error: error.message }); next(error); }
  });

  app.use((error, _req, res, _next) => { console.error(error); res.status(500).json({ error: 'Internal server error' }); });
  return app;
}
