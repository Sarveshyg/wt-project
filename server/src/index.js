import express from 'express';
import cors from 'cors';
import 'dotenv/config';
import { pool } from './db.js';
import { validateSession } from './validation.js';

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'learning-tracker-api' }));

app.get('/api/dashboard', async (req, res, next) => {
  try {
    const userId = Number(req.query.userId || 1);
    const [subjects] = await pool.query(`SELECT s.*, COALESCE(SUM(ss.minutes), 0) minutes,
      ROUND(COALESCE(AVG(t.mastery), 0)) mastery FROM subjects s
      LEFT JOIN study_sessions ss ON ss.subject_id=s.id AND ss.user_id=?
      LEFT JOIN topics t ON t.subject_id=s.id GROUP BY s.id ORDER BY s.id`, [userId]);
    const [[summary]] = await pool.query(`SELECT COALESCE(SUM(minutes),0) totalMinutes,
      COUNT(*) sessions, COALESCE(ROUND(AVG(minutes)),0) avgSession FROM study_sessions WHERE user_id=?`, [userId]);
    const [recent] = await pool.query(`SELECT ss.*, s.name subject, t.name topic FROM study_sessions ss
      JOIN subjects s ON s.id=ss.subject_id LEFT JOIN topics t ON t.id=ss.topic_id
      WHERE ss.user_id=? ORDER BY studied_on DESC, ss.id DESC LIMIT 8`, [userId]);
    res.json({ summary, subjects, recent });
  } catch (error) { next(error); }
});

app.get('/api/subjects', async (_req, res, next) => {
  try { const [rows] = await pool.query('SELECT s.id, s.name, s.color, t.id topicId, t.name topic, t.mastery FROM subjects s LEFT JOIN topics t ON t.subject_id=s.id ORDER BY s.id, t.id'); res.json(rows); }
  catch (error) { next(error); }
});

app.post('/api/sessions', async (req, res, next) => {
  try {
    const { userId = 1, subjectId, topicId = null, minutes, notes = '', studiedOn } = req.body;
    const validation = validateSession({ subjectId, minutes, studiedOn });
    if (!validation.valid) return res.status(400).json({ error: validation.message });
    const [result] = await pool.query('INSERT INTO study_sessions (user_id, subject_id, topic_id, minutes, notes, studied_on) VALUES (?, ?, ?, ?, ?, ?)', [userId, subjectId, topicId, minutes, notes, studiedOn]);
    const [[session]] = await pool.query('SELECT * FROM study_sessions WHERE id=?', [result.insertId]);
    res.status(201).json(session);
  } catch (error) { next(error); }
});

app.use((error, _req, res, _next) => { console.error(error); res.status(500).json({ error: 'Internal server error' }); });
const port = Number(process.env.PORT || 4000);
app.listen(port, () => console.log(`LearnTrack API listening on http://localhost:${port}`));
