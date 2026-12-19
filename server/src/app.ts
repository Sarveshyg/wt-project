import fs from 'node:fs/promises';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { pool } from './db.js';
import { assertAuthConfig, createToken, hashPassword, verifyPassword } from './auth.js';
import { requireAuth } from './middleware/auth.js';
import { validateSession } from './validation.js';
import { buildAnalyticsReport, writeAnalyticsExport } from './analytics.js';
import { computeAchievements } from './achievements.js';
import { computeWeeklyQuests } from './quests.js';
import { computeSm2, type RecallRating } from './spacedRepetition.js';
import { seedStarterCurriculum } from './seed.js';
import type { AuthUser, DatabaseClient, UserRole } from './types.js';

export function createApp({ database = pool }: { database?: DatabaseClient } = {}) {
  assertAuthConfig();
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
  app.use(express.json({ limit: '1mb' }));
  app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false }));

  app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'learning-tracker-api' }));

  app.post('/api/auth/register', async (req, res, next) => {
    try {
      const { name, email, password } = req.body as { name?: string; email?: string; password?: string };
      if (!name?.trim() || !/^\S+@\S+\.\S+$/.test(email || '') || typeof password !== 'string' || password.length < 8) {
        return res.status(400).json({ error: 'Name, valid email, and password of at least 8 characters are required' });
      }
      const normalizedEmail = email!.trim().toLowerCase();
      const [[existing]] = await database.query('SELECT id FROM users WHERE email=?', [normalizedEmail]);
      if (existing) return res.status(409).json({ error: 'An account with this email already exists' });
      const [result] = await database.query(
        'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
        [name.trim(), normalizedEmail, await hashPassword(password)],
      );
      await seedStarterCurriculum(database, result.insertId);
      const user: AuthUser = { id: result.insertId, name: name.trim(), email: normalizedEmail, role: 'student' };
      res.status(201).json({ user: { ...user, daily_goal_minutes: 90 }, token: createToken(user) });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/auth/login', async (req, res, next) => {
    try {
      const normalizedEmail = String(req.body.email || '').trim().toLowerCase();
      const [[user]] = await database.query(
        'SELECT id, name, email, role, daily_goal_minutes, password_hash FROM users WHERE email=?',
        [normalizedEmail],
      );
      if (!user || !(await verifyPassword(String(req.body.password || ''), user.password_hash))) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }
      const safeUser: AuthUser = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role as UserRole,
      };
      res.json({
        user: { ...safeUser, daily_goal_minutes: Number(user.daily_goal_minutes ?? 90) },
        token: createToken(safeUser),
      });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/auth/me', requireAuth, async (req, res, next) => {
    try {
      const [[user]] = await database.query(
        'SELECT id, name, email, role, daily_goal_minutes, created_at FROM users WHERE id=?',
        [req.user!.sub],
      );
      if (!user) return res.status(404).json({ error: 'User not found' });
      res.json({ user });
    } catch (error) {
      next(error);
    }
  });

  app.patch('/api/auth/me', requireAuth, async (req, res, next) => {
    try {
      const { name, email } = req.body as { name?: string; email?: string };
      if (!name?.trim() || !/^\S+@\S+\.\S+$/.test(email || '')) {
        return res.status(400).json({ error: 'Valid name and email are required' });
      }
      const normalizedEmail = email!.trim().toLowerCase();
      const [[existing]] = await database.query('SELECT id FROM users WHERE email=? AND id<>?', [
        normalizedEmail,
        req.user!.sub,
      ]);
      if (existing) return res.status(409).json({ error: 'An account with this email already exists' });
      await database.query('UPDATE users SET name=?, email=? WHERE id=?', [
        name.trim(),
        normalizedEmail,
        req.user!.sub,
      ]);
      const [[user]] = await database.query(
        'SELECT id, name, email, role, daily_goal_minutes, created_at FROM users WHERE id=?',
        [req.user!.sub],
      );
      res.json({ user });
    } catch (error) {
      next(error);
    }
  });

  app.patch('/api/auth/goal', requireAuth, async (req, res, next) => {
    try {
      const dailyGoalMinutes = Number(req.body?.dailyGoalMinutes);
      if (!Number.isInteger(dailyGoalMinutes) || dailyGoalMinutes < 15 || dailyGoalMinutes > 720) {
        return res.status(400).json({ error: 'dailyGoalMinutes must be an integer between 15 and 720' });
      }
      await database.query('UPDATE users SET daily_goal_minutes=? WHERE id=?', [dailyGoalMinutes, req.user!.sub]);
      res.json({ dailyGoalMinutes });
    } catch (error) {
      next(error);
    }
  });

  app.patch('/api/auth/password', requireAuth, async (req, res, next) => {
    try {
      const { currentPassword, newPassword } = req.body as { currentPassword?: string; newPassword?: string };
      if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 8) {
        return res.status(400).json({ error: 'Current password and new password of at least 8 characters are required' });
      }
      const [[user]] = await database.query('SELECT password_hash FROM users WHERE id=?', [req.user!.sub]);
      if (!user || !(await verifyPassword(currentPassword, user.password_hash))) {
        return res.status(401).json({ error: 'Current password is incorrect' });
      }
      await database.query('UPDATE users SET password_hash=? WHERE id=?', [
        await hashPassword(newPassword),
        req.user!.sub,
      ]);
      res.json({ message: 'Password updated successfully' });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/dashboard', requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.sub;
      const [subjects] = await database.query(
        `SELECT s.*, COALESCE(SUM(ss.minutes), 0) minutes, ROUND(COALESCE(AVG(t.mastery), 0)) mastery FROM subjects s LEFT JOIN study_sessions ss ON ss.subject_id=s.id AND ss.user_id=? LEFT JOIN topics t ON t.subject_id=s.id WHERE s.user_id=? AND s.is_archived = FALSE GROUP BY s.id ORDER BY s.id`,
        [userId, userId],
      );
      const [[summary]] = await database.query(
        `SELECT COALESCE(SUM(minutes),0) totalMinutes, COUNT(*) sessions, COALESCE(ROUND(AVG(minutes)),0) avgSession FROM study_sessions WHERE user_id=?`,
        [userId],
      );
      const [[todayRow]] = await database.query(
        `SELECT COALESCE(SUM(minutes), 0) todayMinutes FROM study_sessions WHERE user_id=? AND studied_on = CURDATE()`,
        [userId],
      );
      const [[goalRow]] = await database.query(
        `SELECT daily_goal_minutes dailyGoalMinutes FROM users WHERE id=?`,
        [userId],
      );
      const [recent] = await database.query(
        `SELECT ss.*, s.name subject, t.name topic FROM study_sessions ss JOIN subjects s ON s.id=ss.subject_id LEFT JOIN topics t ON t.id=ss.topic_id WHERE ss.user_id=? ORDER BY studied_on DESC, ss.id DESC LIMIT 8`,
        [userId],
      );
      res.json({
        summary: {
          ...summary,
          todayMinutes: Number(todayRow?.todayMinutes || 0),
          dailyGoalMinutes: Number(goalRow?.dailyGoalMinutes ?? 90),
        },
        subjects,
        recent,
      });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/subjects', requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.sub;
      const [subjectRows] = await database.query(
        `SELECT s.id, s.name, s.color, s.target_hours targetHours, s.is_archived isArchived, COALESCE(SUM(ss.minutes), 0) loggedMinutes
         FROM subjects s
         LEFT JOIN study_sessions ss ON ss.subject_id=s.id AND ss.user_id=?
         WHERE s.user_id=?
         GROUP BY s.id
         ORDER BY s.is_archived ASC, s.id ASC`,
        [userId, userId],
      );
      const [topicRows] = await database.query(
        `SELECT t.id, t.subject_id subjectId, t.name, t.mastery
         FROM topics t
         JOIN subjects s ON s.id=t.subject_id
         WHERE s.user_id=?
         ORDER BY t.id`,
        [userId],
      );

      const topicsBySubject = new Map<number, { id: number; subjectId: number; name: string; mastery: number }[]>();
      for (const topic of topicRows as { id: number; subjectId: number; name: string; mastery: number }[]) {
        const list = topicsBySubject.get(topic.subjectId) || [];
        list.push({
          id: topic.id,
          subjectId: topic.subjectId,
          name: topic.name,
          mastery: Number(topic.mastery || 0),
        });
        topicsBySubject.set(topic.subjectId, list);
      }

      const subjects = (
        subjectRows as {
          id: number;
          name: string;
          color: string;
          targetHours: number | string;
          isArchived?: boolean | number;
          loggedMinutes: number | string;
        }[]
      ).map((subject) => {
        const topics = topicsBySubject.get(subject.id) || [];
        const mastery = topics.length
          ? Math.round(topics.reduce((sum, item) => sum + item.mastery, 0) / topics.length)
          : 0;
        return {
          id: subject.id,
          name: subject.name,
          color: subject.color,
          targetHours: Number(subject.targetHours || 0),
          isArchived: Boolean(subject.isArchived),
          loggedMinutes: Number(subject.loggedMinutes || 0),
          mastery,
          topics,
        };
      });

      res.json(subjects);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/subjects', requireAuth, async (req, res, next) => {
    try {
      const { name, color = '#2563eb', targetHours = 20 } = req.body as {
        name?: string;
        color?: string;
        targetHours?: number;
      };
      if (
        !String(name || '').trim() ||
        !/^#[0-9a-f]{6}$/i.test(color) ||
        !Number.isFinite(Number(targetHours)) ||
        Number(targetHours) < 0
      ) {
        return res.status(400).json({ error: 'name, six-digit color, and non-negative targetHours are required' });
      }
      const [result] = await database.query(
        'INSERT INTO subjects (user_id, name, color, target_hours) VALUES (?, ?, ?, ?)',
        [req.user!.sub, String(name).trim(), color, targetHours],
      );
      const [[subject]] = await database.query(
        'SELECT id, name, color, target_hours targetHours FROM subjects WHERE id=?',
        [result.insertId],
      );
      res.status(201).json(subject);
    } catch (error) {
      next(error);
    }
  });

  app.patch('/api/subjects/:id', requireAuth, async (req, res, next) => {
    try {
      const updates: string[] = [];
      const values: unknown[] = [];
      if (req.body.name !== undefined) {
        if (!String(req.body.name).trim()) return res.status(400).json({ error: 'name cannot be empty' });
        updates.push('name=?');
        values.push(String(req.body.name).trim());
      }
      if (req.body.color !== undefined) {
        if (!/^#[0-9a-f]{6}$/i.test(req.body.color)) {
          return res.status(400).json({ error: 'color must be a six-digit hex value' });
        }
        updates.push('color=?');
        values.push(req.body.color);
      }
      if (req.body.targetHours !== undefined) {
        if (!Number.isFinite(Number(req.body.targetHours)) || Number(req.body.targetHours) < 0) {
          return res.status(400).json({ error: 'targetHours must be non-negative' });
        }
        updates.push('target_hours=?');
        values.push(req.body.targetHours);
      }
      if (req.body.archived !== undefined) {
        updates.push('is_archived=?');
        values.push(Boolean(req.body.archived));
      }
      if (!updates.length) return res.status(400).json({ error: 'at least one subject field is required' });
      values.push(req.params.id, req.user!.sub);
      const [result] = await database.query(
        `UPDATE subjects SET ${updates.join(', ')} WHERE id=? AND user_id=?`,
        values,
      );
      if (!result.affectedRows) return res.status(404).json({ error: 'Subject not found' });
      const [[subject]] = await database.query(
        'SELECT id, name, color, target_hours targetHours, is_archived isArchived FROM subjects WHERE id=? AND user_id=?',
        [req.params.id, req.user!.sub],
      );
      res.json(subject);
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/subjects/:id', requireAuth, async (req, res, next) => {
    try {
      const [result] = await database.query('DELETE FROM subjects WHERE id=? AND user_id=?', [
        req.params.id,
        req.user!.sub,
      ]);
      if (!result.affectedRows) return res.status(404).json({ error: 'Subject not found' });
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/subjects/:id/topics', requireAuth, async (req, res, next) => {
    try {
      const { name, mastery = 0 } = req.body as { name?: string; mastery?: number };
      const parsedMastery = Number(mastery);
      if (
        !String(name || '').trim() ||
        !Number.isInteger(parsedMastery) ||
        parsedMastery < 0 ||
        parsedMastery > 100
      ) {
        return res.status(400).json({ error: 'Topic name and integer mastery between 0 and 100 are required' });
      }
      const [[subject]] = await database.query('SELECT id FROM subjects WHERE id=? AND user_id=?', [
        req.params.id,
        req.user!.sub,
      ]);
      if (!subject) return res.status(404).json({ error: 'Subject not found' });

      const [result] = await database.query('INSERT INTO topics (subject_id, name, mastery) VALUES (?, ?, ?)', [
        subject.id,
        String(name).trim().slice(0, 160),
        parsedMastery,
      ]);
      const [[topic]] = await database.query(
        'SELECT id, subject_id subjectId, name, mastery FROM topics WHERE id=?',
        [result.insertId],
      );
      res.status(201).json(topic);
    } catch (error) {
      next(error);
    }
  });

  app.patch('/api/topics/:id', requireAuth, async (req, res, next) => {
    try {
      const updates: string[] = [];
      const values: unknown[] = [];
      if (req.body.name !== undefined) {
        if (!String(req.body.name).trim()) return res.status(400).json({ error: 'Topic name cannot be empty' });
        updates.push('t.name=?');
        values.push(String(req.body.name).trim().slice(0, 160));
      }
      if (req.body.mastery !== undefined) {
        const parsedMastery = Number(req.body.mastery);
        if (!Number.isInteger(parsedMastery) || parsedMastery < 0 || parsedMastery > 100) {
          return res.status(400).json({ error: 'mastery must be an integer between 0 and 100' });
        }
        updates.push('t.mastery=?');
        values.push(parsedMastery);
      }
      if (!updates.length) return res.status(400).json({ error: 'at least one topic field is required' });

      values.push(req.params.id, req.user!.sub);
      const [result] = await database.query(
        `UPDATE topics t JOIN subjects s ON s.id=t.subject_id SET ${updates.join(', ')} WHERE t.id=? AND s.user_id=?`,
        values,
      );
      if (!result.affectedRows) return res.status(404).json({ error: 'Topic not found' });
      const [[topic]] = await database.query(
        'SELECT id, subject_id subjectId, name, mastery FROM topics WHERE id=?',
        [req.params.id],
      );
      res.json(topic);
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/topics/:id', requireAuth, async (req, res, next) => {
    try {
      const [result] = await database.query(
        'DELETE t FROM topics t JOIN subjects s ON s.id=t.subject_id WHERE t.id=? AND s.user_id=?',
        [req.params.id, req.user!.sub],
      );
      if (!result.affectedRows) return res.status(404).json({ error: 'Topic not found' });
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/topics/:id/flashcards', requireAuth, async (req, res, next) => {
    try {
      const [[topic]] = await database.query(
        'SELECT t.id FROM topics t JOIN subjects s ON s.id=t.subject_id WHERE t.id=? AND s.user_id=?',
        [req.params.id, req.user!.sub],
      );
      if (!topic) return res.status(404).json({ error: 'Topic not found' });

      const [cards] = await database.query(
        'SELECT id, topic_id topicId, question, answer, confidence, last_reviewed_at lastReviewedAt FROM flashcards WHERE topic_id=? AND user_id=? ORDER BY id ASC',
        [req.params.id, req.user!.sub],
      );
      res.json(cards);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/topics/:id/flashcards', requireAuth, async (req, res, next) => {
    try {
      const { question, answer } = req.body as { question?: string; answer?: string };
      if (!String(question || '').trim() || !String(answer || '').trim()) {
        return res.status(400).json({ error: 'Question and answer are required' });
      }
      const [[topic]] = await database.query(
        'SELECT t.id FROM topics t JOIN subjects s ON s.id=t.subject_id WHERE t.id=? AND s.user_id=?',
        [req.params.id, req.user!.sub],
      );
      if (!topic) return res.status(404).json({ error: 'Topic not found' });

      const [result] = await database.query(
        'INSERT INTO flashcards (user_id, topic_id, question, answer) VALUES (?, ?, ?, ?)',
        [req.user!.sub, topic.id, String(question).trim().slice(0, 400), String(answer).trim().slice(0, 1000)],
      );
      const [[card]] = await database.query(
        'SELECT id, topic_id topicId, question, answer, confidence, last_reviewed_at lastReviewedAt FROM flashcards WHERE id=?',
        [result.insertId],
      );
      res.status(201).json(card);
    } catch (error) {
      next(error);
    }
  });

  app.patch('/api/flashcards/:id', requireAuth, async (req, res, next) => {
    try {
      const updates: string[] = [];
      const values: unknown[] = [];
      if (req.body.question !== undefined) {
        if (!String(req.body.question).trim()) return res.status(400).json({ error: 'Question cannot be empty' });
        updates.push('question=?');
        values.push(String(req.body.question).trim().slice(0, 400));
      }
      if (req.body.answer !== undefined) {
        if (!String(req.body.answer).trim()) return res.status(400).json({ error: 'Answer cannot be empty' });
        updates.push('answer=?');
        values.push(String(req.body.answer).trim().slice(0, 1000));
      }
      if (req.body.confidence !== undefined) {
        const conf = Number(req.body.confidence);
        if (!Number.isInteger(conf) || conf < 0 || conf > 100) {
          return res.status(400).json({ error: 'confidence must be an integer between 0 and 100' });
        }
        updates.push('confidence=?');
        values.push(conf);
      }
      if (!updates.length) return res.status(400).json({ error: 'At least one flashcard field is required' });

      values.push(req.params.id, req.user!.sub);
      const [result] = await database.query(
        `UPDATE flashcards SET ${updates.join(', ')} WHERE id=? AND user_id=?`,
        values,
      );
      if (!result.affectedRows) return res.status(404).json({ error: 'Flashcard not found' });

      const [[card]] = await database.query(
        'SELECT id, topic_id topicId, question, answer, confidence, last_reviewed_at lastReviewedAt FROM flashcards WHERE id=?',
        [req.params.id],
      );
      res.json(card);
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/flashcards/:id', requireAuth, async (req, res, next) => {
    try {
      const [result] = await database.query('DELETE FROM flashcards WHERE id=? AND user_id=?', [
        req.params.id,
        req.user!.sub,
      ]);
      if (!result.affectedRows) return res.status(404).json({ error: 'Flashcard not found' });
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/topics/:id/review', requireAuth, async (req, res, next) => {
    try {
      const results = (req.body as { results?: { flashcardId: number; known: boolean }[] })?.results;
      if (!Array.isArray(results) || !results.length) {
        return res.status(400).json({ error: 'Review results array is required' });
      }
      const [[topic]] = await database.query(
        'SELECT t.id FROM topics t JOIN subjects s ON s.id=t.subject_id WHERE t.id=? AND s.user_id=?',
        [req.params.id, req.user!.sub],
      );
      if (!topic) return res.status(404).json({ error: 'Topic not found' });

      let knownCount = 0;
      for (const item of results) {
        if (item.known) knownCount += 1;
        await database.query(
          'UPDATE flashcards SET confidence=?, last_reviewed_at=CURRENT_TIMESTAMP WHERE id=? AND topic_id=? AND user_id=?',
          [item.known ? 100 : 25, item.flashcardId, topic.id, req.user!.sub],
        );
      }

      const mastery = Math.round((knownCount / results.length) * 100);
      await database.query('UPDATE topics SET mastery=? WHERE id=?', [mastery, topic.id]);
      res.json({ mastery, reviewedCount: results.length, knownCount });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/sessions', requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.sub;
      const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
      const limit = Math.min(50, Math.max(1, Number.parseInt(String(req.query.limit || '15'), 10) || 15));
      const offset = (page - 1) * limit;

      const conditions = ['ss.user_id=?'];
      const values: unknown[] = [userId];

      if (req.query.subjectId) {
        conditions.push('ss.subject_id=?');
        values.push(Number(req.query.subjectId));
      }
      if (req.query.category) {
        conditions.push('ss.category=?');
        values.push(String(req.query.category));
      }
      if (req.query.minFocus) {
        conditions.push('ss.focus_rating >= ?');
        values.push(Number(req.query.minFocus));
      }
      if (req.query.from) {
        conditions.push('ss.studied_on >= ?');
        values.push(String(req.query.from).slice(0, 10));
      }
      if (req.query.to) {
        conditions.push('ss.studied_on <= ?');
        values.push(String(req.query.to).slice(0, 10));
      }
      if (req.query.q) {
        const search = `%${String(req.query.q).trim()}%`;
        conditions.push('(s.name LIKE ? OR COALESCE(t.name, \'\') LIKE ? OR COALESCE(ss.notes, \'\') LIKE ?)');
        values.push(search, search, search);
      }

      const sortMap: Record<string, string> = {
        date_desc: 'ss.studied_on DESC, ss.id DESC',
        date_asc: 'ss.studied_on ASC, ss.id ASC',
        minutes_desc: 'ss.minutes DESC, ss.studied_on DESC',
      };
      const orderBy = sortMap[String(req.query.sort || 'date_desc')] || sortMap.date_desc;

      const whereClause = conditions.join(' AND ');
      const [[countRow]] = await database.query(
        `SELECT COUNT(*) total FROM study_sessions ss JOIN subjects s ON s.id=ss.subject_id LEFT JOIN topics t ON t.id=ss.topic_id WHERE ${whereClause}`,
        values,
      );
      const total = Number(countRow?.total || 0);

      const [items] = await database.query(
        `SELECT ss.*, s.name subject, s.color subjectColor, t.name topic
         FROM study_sessions ss
         JOIN subjects s ON s.id=ss.subject_id
         LEFT JOIN topics t ON t.id=ss.topic_id
         WHERE ${whereClause}
         ORDER BY ${orderBy}
         LIMIT ${limit} OFFSET ${offset}`,
        values,
      );

      res.json({
        items,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/sessions/recent', requireAuth, async (req, res, next) => {
    try {
      const limit = Math.min(100, Math.max(1, Number.parseInt(String(req.query.limit || '10'), 10) || 10));
      const [rows] = await database.query(
        `SELECT ss.*, s.name subject, t.name topic FROM study_sessions ss JOIN subjects s ON s.id=ss.subject_id LEFT JOIN topics t ON t.id=ss.topic_id WHERE ss.user_id=? ORDER BY studied_on DESC, ss.id DESC LIMIT ${limit}`,
        [req.user!.sub],
      );
      res.json(rows);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/sessions', requireAuth, async (req, res, next) => {
    try {
      const {
        subjectId,
        topicId = null,
        minutes,
        category = 'Practice',
        focusRating = null,
        notes = '',
        studiedOn,
      } = req.body as {
        subjectId?: number | string;
        topicId?: number | string | null;
        minutes?: number | string;
        category?: string;
        focusRating?: number | string | null;
        notes?: string;
        studiedOn?: string;
      };
      const validation = validateSession({ subjectId, minutes, studiedOn });
      if (!validation.valid) return res.status(400).json({ error: validation.message });

      const validCategory = ['Lecture', 'Practice', 'Revision', 'Project', 'Reading'].includes(category)
        ? category
        : 'Practice';
      const parsedRating =
        focusRating !== null && focusRating !== '' && focusRating !== undefined ? Number(focusRating) : null;
      if (parsedRating !== null && (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5)) {
        return res.status(400).json({ error: 'focusRating must be an integer between 1 and 5' });
      }

      const [[ownedSubject]] = await database.query('SELECT id FROM subjects WHERE id=? AND user_id=?', [
        subjectId,
        req.user!.sub,
      ]);
      if (!ownedSubject) return res.status(404).json({ error: 'Subject not found' });

      if (topicId) {
        const [[ownedTopic]] = await database.query('SELECT id FROM topics WHERE id=? AND subject_id=?', [
          topicId,
          subjectId,
        ]);
        if (!ownedTopic) return res.status(400).json({ error: 'Selected topic does not belong to this subject' });
      }

      const [result] = await database.query(
        'INSERT INTO study_sessions (user_id, subject_id, topic_id, minutes, category, focus_rating, notes, studied_on) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          req.user!.sub,
          subjectId,
          topicId || null,
          Number(minutes),
          validCategory,
          parsedRating,
          String(notes).slice(0, 500),
          studiedOn,
        ],
      );
      const [[session]] = await database.query('SELECT * FROM study_sessions WHERE id=?', [result.insertId]);
      res.status(201).json(session);
    } catch (error) {
      next(error);
    }
  });

  app.patch('/api/sessions/:id', requireAuth, async (req, res, next) => {
    try {
      const {
        subjectId,
        topicId = null,
        minutes,
        category = 'Practice',
        focusRating = null,
        notes = '',
        studiedOn,
      } = req.body as {
        subjectId?: number | string;
        topicId?: number | string | null;
        minutes?: number | string;
        category?: string;
        focusRating?: number | string | null;
        notes?: string;
        studiedOn?: string;
      };
      const validation = validateSession({ subjectId, minutes, studiedOn });
      if (!validation.valid) return res.status(400).json({ error: validation.message });

      const validCategory = ['Lecture', 'Practice', 'Revision', 'Project', 'Reading'].includes(category)
        ? category
        : 'Practice';
      const parsedRating =
        focusRating !== null && focusRating !== '' && focusRating !== undefined ? Number(focusRating) : null;
      if (parsedRating !== null && (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5)) {
        return res.status(400).json({ error: 'focusRating must be an integer between 1 and 5' });
      }

      const [[ownedSubject]] = await database.query('SELECT id FROM subjects WHERE id=? AND user_id=?', [
        subjectId,
        req.user!.sub,
      ]);
      if (!ownedSubject) return res.status(404).json({ error: 'Subject not found' });

      if (topicId) {
        const [[ownedTopic]] = await database.query('SELECT id FROM topics WHERE id=? AND subject_id=?', [
          topicId,
          subjectId,
        ]);
        if (!ownedTopic) return res.status(400).json({ error: 'Selected topic does not belong to this subject' });
      }

      const [result] = await database.query(
        'UPDATE study_sessions SET subject_id=?, topic_id=?, minutes=?, category=?, focus_rating=?, notes=?, studied_on=? WHERE id=? AND user_id=?',
        [
          subjectId,
          topicId || null,
          Number(minutes),
          validCategory,
          parsedRating,
          String(notes).slice(0, 500),
          studiedOn,
          req.params.id,
          req.user!.sub,
        ],
      );
      if (!result.affectedRows) return res.status(404).json({ error: 'Study session not found' });
      const [[session]] = await database.query('SELECT * FROM study_sessions WHERE id=?', [req.params.id]);
      res.json(session);
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/sessions/:id', requireAuth, async (req, res, next) => {
    try {
      const [result] = await database.query('DELETE FROM study_sessions WHERE id=? AND user_id=?', [
        req.params.id,
        req.user!.sub,
      ]);
      if (!result.affectedRows) return res.status(404).json({ error: 'Study session not found' });
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/achievements', requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.sub;
      const [[sessionStats]] = await database.query(
        `SELECT
           COALESCE(SUM(minutes), 0) totalMinutes,
           COUNT(*) totalSessions,
           SUM(CASE WHEN minutes >= 45 AND focus_rating >= 4 THEN 1 ELSE 0 END) deepFocusSessionsCount
         FROM study_sessions
         WHERE user_id=?`,
        [userId],
      );
      const [[topicStats]] = await database.query(
        `SELECT COUNT(*) masteredTopicsCount
         FROM topics t
         JOIN subjects s ON s.id=t.subject_id
         WHERE s.user_id=? AND t.mastery >= 80`,
        [userId],
      );
      const report = await buildAnalyticsReport(database, userId, 'all');
      res.json(
        computeAchievements({
          totalMinutes: Number(sessionStats?.totalMinutes || 0),
          totalSessions: Number(sessionStats?.totalSessions || 0),
          activeStreakDays: report.activeStreakDays,
          masteredTopicsCount: Number(topicStats?.masteredTopicsCount || 0),
          deepFocusSessionsCount: Number(sessionStats?.deepFocusSessionsCount || 0),
        }),
      );
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/analytics/summary', requireAuth, async (req, res, next) => {
    try {
      res.json(await buildAnalyticsReport(database, req.user!.sub, String(req.query.range || 'all')));
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('range must be')) {
        return res.status(400).json({ error: error.message });
      }
      next(error);
    }
  });

  app.get('/api/analytics/export', requireAuth, async (req, res, next) => {
    try {
      const format = String(req.query.format || 'json').toLowerCase();
      if (format !== 'csv' && format !== 'json') {
        return res.status(400).json({ error: 'format must be csv or json' });
      }
      const report = await buildAnalyticsReport(database, req.user!.sub, String(req.query.range || 'all'));
      const file = await writeAnalyticsExport(report, req.user!.sub, format);
      res.download(file.filePath, file.fileName, (error) => {
        fs.unlink(file.filePath).catch(() => {});
        if (error && !res.headersSent) next(error);
      });
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('range must be')) {
        return res.status(400).json({ error: error.message });
      }
      next(error);
    }
  });

  app.get('/api/planner', requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.sub;
      let weekStart = typeof req.query.weekStart === 'string' ? req.query.weekStart.slice(0, 10) : '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
        const now = new Date();
        const day = now.getUTCDay();
        const diff = day === 0 ? -6 : 1 - day;
        const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + diff));
        weekStart = monday.toISOString().slice(0, 10);
      }
      const startMs = Date.parse(`${weekStart}T00:00:00Z`);
      const weekEnd = new Date(startMs + 6 * 86400000).toISOString().slice(0, 10);

      const [items] = await database.query(
        `SELECT sp.*, s.name subject, s.color subjectColor, t.name topic
         FROM study_plans sp
         JOIN subjects s ON s.id=sp.subject_id
         LEFT JOIN topics t ON t.id=sp.topic_id
         WHERE sp.user_id=? AND sp.planned_date BETWEEN ? AND ?
         ORDER BY sp.planned_date ASC, sp.id ASC`,
        [userId, weekStart, weekEnd],
      );

      const [actualRows] = await database.query(
        `SELECT DATE_FORMAT(studied_on, '%Y-%m-%d') dateKey, COALESCE(SUM(minutes), 0) minutes
         FROM study_sessions
         WHERE user_id=? AND studied_on BETWEEN ? AND ?
         GROUP BY studied_on`,
        [userId, weekStart, weekEnd],
      );

      const actualByDate: Record<string, number> = {};
      for (const row of actualRows as { dateKey: string; minutes: number | string }[]) {
        actualByDate[row.dateKey] = Number(row.minutes || 0);
      }

      res.json({ weekStart, weekEnd, items, actualByDate });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/planner', requireAuth, async (req, res, next) => {
    try {
      const { subjectId, topicId = null, plannedDate, plannedMinutes, notes = '' } = req.body as {
        subjectId?: number | string;
        topicId?: number | string | null;
        plannedDate?: string;
        plannedMinutes?: number | string;
        notes?: string;
      };
      const parsedMinutes = Number(plannedMinutes);
      if (
        !Number.isInteger(Number(subjectId)) ||
        Number(subjectId) < 1 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(String(plannedDate || '')) ||
        !Number.isInteger(parsedMinutes) ||
        parsedMinutes < 5 ||
        parsedMinutes > 600
      ) {
        return res
          .status(400)
          .json({ error: 'Valid subjectId, plannedDate (YYYY-MM-DD), and plannedMinutes (5–600) are required' });
      }

      const [[ownedSubject]] = await database.query('SELECT id FROM subjects WHERE id=? AND user_id=?', [
        subjectId,
        req.user!.sub,
      ]);
      if (!ownedSubject) return res.status(404).json({ error: 'Subject not found' });

      if (topicId) {
        const [[ownedTopic]] = await database.query('SELECT id FROM topics WHERE id=? AND subject_id=?', [
          topicId,
          subjectId,
        ]);
        if (!ownedTopic) return res.status(400).json({ error: 'Selected topic does not belong to this subject' });
      }

      const [result] = await database.query(
        'INSERT INTO study_plans (user_id, subject_id, topic_id, planned_date, planned_minutes, notes) VALUES (?, ?, ?, ?, ?, ?)',
        [req.user!.sub, Number(subjectId), topicId ? Number(topicId) : null, plannedDate, parsedMinutes, String(notes).slice(0, 300)],
      );
      const [[item]] = await database.query(
        `SELECT sp.*, s.name subject, s.color subjectColor, t.name topic
         FROM study_plans sp
         JOIN subjects s ON s.id=sp.subject_id
         LEFT JOIN topics t ON t.id=sp.topic_id
         WHERE sp.id=?`,
        [result.insertId],
      );
      res.status(201).json(item);
    } catch (error) {
      next(error);
    }
  });

  app.patch('/api/planner/:id', requireAuth, async (req, res, next) => {
    try {
      const updates: string[] = [];
      const values: unknown[] = [];

      if (req.body.status !== undefined) {
        if (!['planned', 'completed', 'skipped'].includes(req.body.status)) {
          return res.status(400).json({ error: 'status must be planned, completed, or skipped' });
        }
        updates.push('status=?');
        values.push(req.body.status);
      }
      if (req.body.plannedMinutes !== undefined) {
        const parsed = Number(req.body.plannedMinutes);
        if (!Number.isInteger(parsed) || parsed < 5 || parsed > 600) {
          return res.status(400).json({ error: 'plannedMinutes must be an integer between 5 and 600' });
        }
        updates.push('planned_minutes=?');
        values.push(parsed);
      }
      if (req.body.plannedDate !== undefined) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(req.body.plannedDate))) {
          return res.status(400).json({ error: 'plannedDate must be YYYY-MM-DD' });
        }
        updates.push('planned_date=?');
        values.push(req.body.plannedDate);
      }
      if (req.body.notes !== undefined) {
        updates.push('notes=?');
        values.push(String(req.body.notes).slice(0, 300));
      }

      if (!updates.length) return res.status(400).json({ error: 'At least one planner field is required' });
      values.push(req.params.id, req.user!.sub);
      const [result] = await database.query(
        `UPDATE study_plans SET ${updates.join(', ')} WHERE id=? AND user_id=?`,
        values,
      );
      if (!result.affectedRows) return res.status(404).json({ error: 'Study plan not found' });

      const [[item]] = await database.query(
        `SELECT sp.*, s.name subject, s.color subjectColor, t.name topic
         FROM study_plans sp
         JOIN subjects s ON s.id=sp.subject_id
         LEFT JOIN topics t ON t.id=sp.topic_id
         WHERE sp.id=?`,
        [req.params.id],
      );
      res.json(item);
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/planner/:id', requireAuth, async (req, res, next) => {
    try {
      const [result] = await database.query('DELETE FROM study_plans WHERE id=? AND user_id=?', [
        req.params.id,
        req.user!.sub,
      ]);
      if (!result.affectedRows) return res.status(404).json({ error: 'Study plan not found' });
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/subjects/:id/details', requireAuth, async (req, res, next) => {
    try {
      const [[subject]] = await database.query('SELECT id FROM subjects WHERE id=? AND user_id=?', [
        req.params.id,
        req.user!.sub,
      ]);
      if (!subject) return res.status(404).json({ error: 'Subject not found' });

      const [milestones] = await database.query(
        'SELECT id, subject_id subjectId, title, due_date dueDate, completed FROM subject_milestones WHERE subject_id=? AND user_id=? ORDER BY completed ASC, id ASC',
        [req.params.id, req.user!.sub],
      );
      const [resources] = await database.query(
        'SELECT id, subject_id subjectId, title, url, kind FROM subject_resources WHERE subject_id=? AND user_id=? ORDER BY id DESC',
        [req.params.id, req.user!.sub],
      );
      res.json({ milestones, resources });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/subjects/:id/milestones', requireAuth, async (req, res, next) => {
    try {
      const { title, dueDate = null } = req.body as { title?: string; dueDate?: string | null };
      if (!String(title || '').trim()) return res.status(400).json({ error: 'Milestone title is required' });
      if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
        return res.status(400).json({ error: 'dueDate must be YYYY-MM-DD' });
      }
      const [[subject]] = await database.query('SELECT id FROM subjects WHERE id=? AND user_id=?', [
        req.params.id,
        req.user!.sub,
      ]);
      if (!subject) return res.status(404).json({ error: 'Subject not found' });

      const [result] = await database.query(
        'INSERT INTO subject_milestones (user_id, subject_id, title, due_date) VALUES (?, ?, ?, ?)',
        [req.user!.sub, subject.id, String(title).trim().slice(0, 200), dueDate || null],
      );
      const [[milestone]] = await database.query(
        'SELECT id, subject_id subjectId, title, due_date dueDate, completed FROM subject_milestones WHERE id=?',
        [result.insertId],
      );
      res.status(201).json(milestone);
    } catch (error) {
      next(error);
    }
  });

  app.patch('/api/milestones/:id', requireAuth, async (req, res, next) => {
    try {
      const updates: string[] = [];
      const values: unknown[] = [];
      if (req.body.completed !== undefined) {
        updates.push('completed=?');
        values.push(Boolean(req.body.completed));
      }
      if (req.body.title !== undefined) {
        if (!String(req.body.title).trim()) return res.status(400).json({ error: 'Title cannot be empty' });
        updates.push('title=?');
        values.push(String(req.body.title).trim().slice(0, 200));
      }
      if (!updates.length) return res.status(400).json({ error: 'At least one milestone field is required' });

      values.push(req.params.id, req.user!.sub);
      const [result] = await database.query(
        `UPDATE subject_milestones SET ${updates.join(', ')} WHERE id=? AND user_id=?`,
        values,
      );
      if (!result.affectedRows) return res.status(404).json({ error: 'Milestone not found' });
      const [[milestone]] = await database.query(
        'SELECT id, subject_id subjectId, title, due_date dueDate, completed FROM subject_milestones WHERE id=?',
        [req.params.id],
      );
      res.json(milestone);
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/milestones/:id', requireAuth, async (req, res, next) => {
    try {
      const [result] = await database.query('DELETE FROM subject_milestones WHERE id=? AND user_id=?', [
        req.params.id,
        req.user!.sub,
      ]);
      if (!result.affectedRows) return res.status(404).json({ error: 'Milestone not found' });
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/subjects/:id/resources', requireAuth, async (req, res, next) => {
    try {
      const { title, url, kind = 'article' } = req.body as { title?: string; url?: string; kind?: string };
      if (!String(title || '').trim() || !/^https?:\/\/\S+/i.test(String(url || '').trim())) {
        return res.status(400).json({ error: 'Valid title and http(s) URL are required' });
      }
      const validKind = ['video', 'article', 'docs', 'book', 'other'].includes(kind) ? kind : 'article';
      const [[subject]] = await database.query('SELECT id FROM subjects WHERE id=? AND user_id=?', [
        req.params.id,
        req.user!.sub,
      ]);
      if (!subject) return res.status(404).json({ error: 'Subject not found' });

      const [result] = await database.query(
        'INSERT INTO subject_resources (user_id, subject_id, title, url, kind) VALUES (?, ?, ?, ?, ?)',
        [req.user!.sub, subject.id, String(title).trim().slice(0, 180), String(url).trim().slice(0, 500), validKind],
      );
      const [[resource]] = await database.query(
        'SELECT id, subject_id subjectId, title, url, kind FROM subject_resources WHERE id=?',
        [result.insertId],
      );
      res.status(201).json(resource);
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/resources/:id', requireAuth, async (req, res, next) => {
    try {
      const [result] = await database.query('DELETE FROM subject_resources WHERE id=? AND user_id=?', [
        req.params.id,
        req.user!.sub,
      ]);
      if (!result.affectedRows) return res.status(404).json({ error: 'Resource not found' });
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/account/backup', requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.sub;
      const [subjects] = await database.query(
        'SELECT id, name, color, target_hours targetHours FROM subjects WHERE user_id=? ORDER BY id',
        [userId],
      );
      const [topics] = await database.query(
        'SELECT t.id, t.subject_id subjectId, t.name, t.mastery FROM topics t JOIN subjects s ON s.id=t.subject_id WHERE s.user_id=? ORDER BY t.id',
        [userId],
      );
      const [milestones] = await database.query(
        'SELECT subject_id subjectId, title, due_date dueDate, completed FROM subject_milestones WHERE user_id=? ORDER BY id',
        [userId],
      );
      const [resources] = await database.query(
        'SELECT subject_id subjectId, title, url, kind FROM subject_resources WHERE user_id=? ORDER BY id',
        [userId],
      );
      const [sessions] = await database.query(
        `SELECT s.name subjectName, ss.minutes, DATE_FORMAT(ss.studied_on, '%Y-%m-%d') studiedOn, ss.notes
         FROM study_sessions ss
         JOIN subjects s ON s.id=ss.subject_id
         WHERE ss.user_id=?
         ORDER BY ss.studied_on ASC`,
        [userId],
      );

      res.setHeader('Content-Disposition', 'attachment; filename="learntrack-backup.json"');
      res.json({
        version: 2,
        exportedAt: new Date().toISOString(),
        subjects,
        topics,
        milestones,
        resources,
        sessions,
      });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/account/restore', requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.sub;
      const payload = req.body as {
        subjects?: { id?: number; name: string; color?: string; targetHours?: number }[];
        topics?: { subjectId?: number; name: string; mastery?: number }[];
        sessions?: { subjectName: string; minutes: number; studiedOn: string; notes?: string }[];
      };
      if (!payload || !Array.isArray(payload.subjects)) {
        return res.status(400).json({ error: 'Invalid backup payload: subjects array is required' });
      }

      const [existingSubjects] = await database.query('SELECT id, name FROM subjects WHERE user_id=?', [userId]);
      const subjectByName = new Map<string, number>(
        (existingSubjects as { id: number; name: string }[]).map((s) => [s.name.toLowerCase(), s.id]),
      );
      const oldIdToNewId = new Map<number, number>();

      let importedSubjects = 0;
      let importedTopics = 0;
      let importedSessions = 0;

      for (const subject of payload.subjects) {
        const cleanName = String(subject.name || '').trim();
        if (!cleanName) continue;
        let targetId = subjectByName.get(cleanName.toLowerCase());
        if (!targetId) {
          const color = /^#[0-9a-f]{6}$/i.test(String(subject.color || '')) ? subject.color! : '#2563eb';
          const targetHours = Number.isFinite(Number(subject.targetHours)) ? Math.max(0, Number(subject.targetHours)) : 20;
          const [result] = await database.query(
            'INSERT INTO subjects (user_id, name, color, target_hours) VALUES (?, ?, ?, ?)',
            [userId, cleanName.slice(0, 120), color, targetHours],
          );
          targetId = result.insertId;
          subjectByName.set(cleanName.toLowerCase(), targetId!);
          importedSubjects += 1;
        }
        if (subject.id && targetId) oldIdToNewId.set(subject.id, targetId);
      }

      for (const topic of payload.topics || []) {
        const mappedSubjectId = topic.subjectId ? oldIdToNewId.get(topic.subjectId) : undefined;
        const cleanName = String(topic.name || '').trim();
        if (!mappedSubjectId || !cleanName) continue;
        const mastery = Math.min(100, Math.max(0, Math.round(Number(topic.mastery || 0))));
        await database.query('INSERT INTO topics (subject_id, name, mastery) VALUES (?, ?, ?)', [
          mappedSubjectId,
          cleanName.slice(0, 160),
          mastery,
        ]);
        importedTopics += 1;
      }

      for (const session of payload.sessions || []) {
        const subjectId = subjectByName.get(String(session.subjectName || '').trim().toLowerCase());
        if (!subjectId) continue;
        const check = validateSession({ subjectId, minutes: session.minutes, studiedOn: session.studiedOn });
        if (!check.valid) continue;
        await database.query(
          'INSERT INTO study_sessions (user_id, subject_id, topic_id, minutes, notes, studied_on) VALUES (?, ?, NULL, ?, ?, ?)',
          [userId, subjectId, Number(session.minutes), String(session.notes || '').slice(0, 500), session.studiedOn],
        );
        importedSessions += 1;
      }

      res.status(201).json({ importedSubjects, importedTopics, importedSessions });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/exams', requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.sub;
      const [rows] = await database.query(
        `SELECT
           e.id,
           e.subject_id subjectId,
           e.title,
           DATE_FORMAT(e.exam_date, '%Y-%m-%d') examDate,
           e.weight_percent weightPercent,
           e.target_score targetScore,
           s.name subject,
           s.color subjectColor,
           s.target_hours targetHours,
           COALESCE((SELECT AVG(t.mastery) FROM topics t WHERE t.subject_id=s.id), 0) avgMastery,
           COALESCE((SELECT SUM(ss.minutes) FROM study_sessions ss WHERE ss.subject_id=s.id AND ss.user_id=?), 0) loggedMinutes,
           COALESCE((SELECT COUNT(*) FROM subject_milestones sm WHERE sm.subject_id=s.id AND sm.user_id=?), 0) totalMilestones,
           COALESCE((SELECT SUM(CASE WHEN sm.completed THEN 1 ELSE 0 END) FROM subject_milestones sm WHERE sm.subject_id=s.id AND sm.user_id=?), 0) doneMilestones
         FROM exams e
         JOIN subjects s ON s.id=e.subject_id
         WHERE e.user_id=?
         ORDER BY e.exam_date ASC, e.id ASC`,
        [userId, userId, userId, userId],
      );

      const todayMs = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
      const items = (rows as any[]).map((row) => {
        const examMs = Date.parse(`${row.examDate}T00:00:00Z`);
        const daysRemaining = Math.round((examMs - todayMs) / 86400000);
        const masteryScore = Number(row.avgMastery || 0);
        const hoursRatio =
          Number(row.targetHours || 0) > 0
            ? Math.min(100, (Number(row.loggedMinutes || 0) / 60 / Number(row.targetHours)) * 100)
            : 100;
        const milestoneScore =
          Number(row.totalMilestones || 0) > 0
            ? (Number(row.doneMilestones || 0) / Number(row.totalMilestones)) * 100
            : masteryScore;
        const readiness = Math.round(masteryScore * 0.4 + hoursRatio * 0.3 + milestoneScore * 0.3);

        return {
          id: row.id,
          subjectId: row.subjectId,
          title: row.title,
          examDate: row.examDate,
          weightPercent: Number(row.weightPercent || 100),
          targetScore: Number(row.targetScore || 80),
          subject: row.subject,
          subjectColor: row.subjectColor,
          daysRemaining,
          readiness: Math.min(100, Math.max(0, readiness)),
        };
      });

      res.json(items);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/exams', requireAuth, async (req, res, next) => {
    try {
      const { subjectId, title, examDate, weightPercent = 100, targetScore = 80 } = req.body as {
        subjectId?: number | string;
        title?: string;
        examDate?: string;
        weightPercent?: number | string;
        targetScore?: number | string;
      };
      const weight = Number(weightPercent);
      const target = Number(targetScore);
      if (
        !Number.isInteger(Number(subjectId)) ||
        Number(subjectId) < 1 ||
        !String(title || '').trim() ||
        !/^\d{4}-\d{2}-\d{2}$/.test(String(examDate || '')) ||
        !Number.isInteger(weight) ||
        weight < 1 ||
        weight > 100 ||
        !Number.isInteger(target) ||
        target < 1 ||
        target > 100
      ) {
        return res.status(400).json({ error: 'Valid subjectId, title, examDate, weightPercent (1-100), and targetScore (1-100) are required' });
      }
      const [[ownedSubject]] = await database.query('SELECT id FROM subjects WHERE id=? AND user_id=?', [
        subjectId,
        req.user!.sub,
      ]);
      if (!ownedSubject) return res.status(404).json({ error: 'Subject not found' });

      const [result] = await database.query(
        'INSERT INTO exams (user_id, subject_id, title, exam_date, weight_percent, target_score) VALUES (?, ?, ?, ?, ?, ?)',
        [req.user!.sub, Number(subjectId), String(title).trim().slice(0, 180), examDate, weight, target],
      );
      const [[exam]] = await database.query(
        "SELECT id, subject_id subjectId, title, DATE_FORMAT(exam_date, '%Y-%m-%d') examDate, weight_percent weightPercent, target_score targetScore FROM exams WHERE id=?",
        [result.insertId],
      );
      res.status(201).json(exam);
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/exams/:id', requireAuth, async (req, res, next) => {
    try {
      const [result] = await database.query('DELETE FROM exams WHERE id=? AND user_id=?', [
        req.params.id,
        req.user!.sub,
      ]);
      if (!result.affectedRows) return res.status(404).json({ error: 'Exam not found' });
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/notes', requireAuth, async (req, res, next) => {
    try {
      const conditions = ['n.user_id=?'];
      const values: unknown[] = [req.user!.sub];
      if (req.query.subjectId) {
        conditions.push('n.subject_id=?');
        values.push(Number(req.query.subjectId));
      }
      if (req.query.topicId) {
        conditions.push('n.topic_id=?');
        values.push(Number(req.query.topicId));
      }
      if (req.query.q) {
        const search = `%${String(req.query.q).trim()}%`;
        conditions.push('(n.title LIKE ? OR n.content LIKE ?)');
        values.push(search, search);
      }

      const [rows] = await database.query(
        `SELECT n.id, n.subject_id subjectId, n.topic_id topicId, n.title, n.content, n.pinned, n.updated_at updatedAt,
                s.name subject, s.color subjectColor, t.name topic
         FROM study_notes n
         LEFT JOIN subjects s ON s.id=n.subject_id
         LEFT JOIN topics t ON t.id=n.topic_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY n.pinned DESC, n.updated_at DESC, n.id DESC`,
        values,
      );
      res.json(rows);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/notes', requireAuth, async (req, res, next) => {
    try {
      const { subjectId = null, topicId = null, title, content = '', pinned = false } = req.body as {
        subjectId?: number | string | null;
        topicId?: number | string | null;
        title?: string;
        content?: string;
        pinned?: boolean;
      };
      if (!String(title || '').trim()) return res.status(400).json({ error: 'Note title is required' });

      if (subjectId) {
        const [[ownedSubject]] = await database.query('SELECT id FROM subjects WHERE id=? AND user_id=?', [
          subjectId,
          req.user!.sub,
        ]);
        if (!ownedSubject) return res.status(404).json({ error: 'Subject not found' });
      }

      const [result] = await database.query(
        'INSERT INTO study_notes (user_id, subject_id, topic_id, title, content, pinned) VALUES (?, ?, ?, ?, ?, ?)',
        [
          req.user!.sub,
          subjectId ? Number(subjectId) : null,
          topicId ? Number(topicId) : null,
          String(title).trim().slice(0, 180),
          String(content),
          Boolean(pinned),
        ],
      );
      const [[note]] = await database.query(
        `SELECT n.id, n.subject_id subjectId, n.topic_id topicId, n.title, n.content, n.pinned, n.updated_at updatedAt,
                s.name subject, s.color subjectColor, t.name topic
         FROM study_notes n
         LEFT JOIN subjects s ON s.id=n.subject_id
         LEFT JOIN topics t ON t.id=n.topic_id
         WHERE n.id=?`,
        [result.insertId],
      );
      res.status(201).json(note);
    } catch (error) {
      next(error);
    }
  });

  app.patch('/api/notes/:id', requireAuth, async (req, res, next) => {
    try {
      const updates: string[] = [];
      const values: unknown[] = [];
      if (req.body.title !== undefined) {
        if (!String(req.body.title).trim()) return res.status(400).json({ error: 'Note title cannot be empty' });
        updates.push('title=?');
        values.push(String(req.body.title).trim().slice(0, 180));
      }
      if (req.body.content !== undefined) {
        updates.push('content=?');
        values.push(String(req.body.content));
      }
      if (req.body.subjectId !== undefined) {
        updates.push('subject_id=?');
        values.push(req.body.subjectId ? Number(req.body.subjectId) : null);
      }
      if (req.body.topicId !== undefined) {
        updates.push('topic_id=?');
        values.push(req.body.topicId ? Number(req.body.topicId) : null);
      }
      if (req.body.pinned !== undefined) {
        updates.push('pinned=?');
        values.push(Boolean(req.body.pinned));
      }
      if (!updates.length) return res.status(400).json({ error: 'At least one note field is required' });

      values.push(req.params.id, req.user!.sub);
      const [result] = await database.query(
        `UPDATE study_notes SET ${updates.join(', ')} WHERE id=? AND user_id=?`,
        values,
      );
      if (!result.affectedRows) return res.status(404).json({ error: 'Note not found' });

      const [[note]] = await database.query(
        `SELECT n.id, n.subject_id subjectId, n.topic_id topicId, n.title, n.content, n.pinned, n.updated_at updatedAt,
                s.name subject, s.color subjectColor, t.name topic
         FROM study_notes n
         LEFT JOIN subjects s ON s.id=n.subject_id
         LEFT JOIN topics t ON t.id=n.topic_id
         WHERE n.id=?`,
        [req.params.id],
      );
      res.json(note);
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/notes/:id', requireAuth, async (req, res, next) => {
    try {
      const [result] = await database.query('DELETE FROM study_notes WHERE id=? AND user_id=?', [
        req.params.id,
        req.user!.sub,
      ]);
      if (!result.affectedRows) return res.status(404).json({ error: 'Note not found' });
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/flashcards/due', requireAuth, async (req, res, next) => {
    try {
      const [cards] = await database.query(
        `SELECT f.id, f.topic_id topicId, f.question, f.answer, f.confidence,
                f.interval_days intervalDays, f.repetitions,
                t.name topic, s.name subject, s.color subjectColor
         FROM flashcards f
         JOIN topics t ON t.id=f.topic_id
         JOIN subjects s ON s.id=t.subject_id
         WHERE f.user_id=? AND (f.next_review_at IS NULL OR f.next_review_at <= CURRENT_TIMESTAMP)
         ORDER BY f.next_review_at ASC, f.id ASC
         LIMIT 50`,
        [req.user!.sub],
      );
      res.json(cards);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/flashcards/:id/rate', requireAuth, async (req, res, next) => {
    try {
      const rating = String(req.body?.rating || '') as RecallRating;
      if (!['again', 'hard', 'good', 'easy'].includes(rating)) {
        return res.status(400).json({ error: 'rating must be again, hard, good, or easy' });
      }
      const [[card]] = await database.query(
        'SELECT id, interval_days intervalDays, ease_factor easeFactor, repetitions FROM flashcards WHERE id=? AND user_id=?',
        [req.params.id, req.user!.sub],
      );
      if (!card) return res.status(404).json({ error: 'Flashcard not found' });

      const nextState = computeSm2(
        {
          intervalDays: Number(card.intervalDays || 0),
          easeFactor: Number(card.easeFactor || 2.5),
          repetitions: Number(card.repetitions || 0),
        },
        rating,
      );

      await database.query(
        'UPDATE flashcards SET interval_days=?, ease_factor=?, repetitions=?, confidence=?, last_reviewed_at=CURRENT_TIMESTAMP, next_review_at=? WHERE id=? AND user_id=?',
        [
          nextState.intervalDays,
          nextState.easeFactor,
          nextState.repetitions,
          nextState.confidence,
          nextState.nextReviewAt,
          card.id,
          req.user!.sub,
        ],
      );

      res.json({
        id: card.id,
        intervalDays: nextState.intervalDays,
        easeFactor: nextState.easeFactor,
        repetitions: nextState.repetitions,
        confidence: nextState.confidence,
        nextReviewAt: nextState.nextReviewAt.toISOString(),
      });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/groups', requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.sub;
      const [rows] = await database.query(
        `SELECT g.id, g.name, g.description, g.invite_code inviteCode, g.owner_id ownerId,
                m.share_stats shareStats,
                (SELECT COUNT(*) FROM study_group_members gm WHERE gm.group_id=g.id) memberCount
         FROM study_groups g
         JOIN study_group_members m ON m.group_id=g.id AND m.user_id=?
         ORDER BY g.id DESC`,
        [userId],
      );
      res.json(
        (rows as any[]).map((r) => ({
          ...r,
          shareStats: Boolean(r.shareStats),
          isOwner: Number(r.ownerId) === userId,
          memberCount: Number(r.memberCount || 1),
        })),
      );
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/groups', requireAuth, async (req, res, next) => {
    try {
      const { name, description = '' } = req.body as { name?: string; description?: string };
      if (!String(name || '').trim()) return res.status(400).json({ error: 'Group name is required' });

      const inviteCode = Math.random().toString(36).slice(2, 10).toUpperCase().padEnd(8, 'A');
      const [result] = await database.query(
        'INSERT INTO study_groups (name, description, invite_code, owner_id) VALUES (?, ?, ?, ?)',
        [String(name).trim().slice(0, 120), String(description).trim().slice(0, 300), inviteCode, req.user!.sub],
      );
      await database.query(
        'INSERT INTO study_group_members (group_id, user_id, share_stats) VALUES (?, ?, TRUE)',
        [result.insertId, req.user!.sub],
      );
      res.status(201).json({
        id: result.insertId,
        name: String(name).trim().slice(0, 120),
        description: String(description).trim().slice(0, 300),
        inviteCode,
        ownerId: req.user!.sub,
        isOwner: true,
        shareStats: true,
        memberCount: 1,
      });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/groups/join', requireAuth, async (req, res, next) => {
    try {
      const code = String(req.body?.inviteCode || '').trim().toUpperCase();
      if (!code) return res.status(400).json({ error: 'Invite code is required' });
      const [[group]] = await database.query(
        'SELECT id, name, description, invite_code inviteCode, owner_id ownerId FROM study_groups WHERE invite_code=?',
        [code],
      );
      if (!group) return res.status(404).json({ error: 'Invalid invite code' });

      await database.query(
        'INSERT IGNORE INTO study_group_members (group_id, user_id, share_stats) VALUES (?, ?, TRUE)',
        [group.id, req.user!.sub],
      );
      res.status(201).json(group);
    } catch (error) {
      next(error);
    }
  });

  app.patch('/api/groups/:id/privacy', requireAuth, async (req, res, next) => {
    try {
      const shareStats = Boolean(req.body?.shareStats);
      const [result] = await database.query(
        'UPDATE study_group_members SET share_stats=? WHERE group_id=? AND user_id=?',
        [shareStats, req.params.id, req.user!.sub],
      );
      if (!result.affectedRows) return res.status(404).json({ error: 'Group membership not found' });
      res.json({ shareStats });
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/groups/:id/leave', requireAuth, async (req, res, next) => {
    try {
      const [[group]] = await database.query('SELECT id, owner_id ownerId FROM study_groups WHERE id=?', [
        req.params.id,
      ]);
      if (!group) return res.status(404).json({ error: 'Group not found' });
      if (Number(group.ownerId) === req.user!.sub) {
        await database.query('DELETE FROM study_groups WHERE id=?', [group.id]);
      } else {
        await database.query('DELETE FROM study_group_members WHERE group_id=? AND user_id=?', [
          group.id,
          req.user!.sub,
        ]);
      }
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/groups/:id/leaderboard', requireAuth, async (req, res, next) => {
    try {
      const [[member]] = await database.query(
        'SELECT group_id FROM study_group_members WHERE group_id=? AND user_id=?',
        [req.params.id, req.user!.sub],
      );
      if (!member) return res.status(404).json({ error: 'Group not found' });

      const [rows] = await database.query(
        `SELECT u.id userId, u.name, m.share_stats shareStats,
                COALESCE(SUM(CASE WHEN ss.studied_on >= DATE_SUB(CURDATE(), INTERVAL 6 DAY) THEN ss.minutes ELSE 0 END), 0) weekMinutes
         FROM study_group_members m
         JOIN users u ON u.id=m.user_id
         LEFT JOIN study_sessions ss ON ss.user_id=u.id
         WHERE m.group_id=?
         GROUP BY u.id, u.name, m.share_stats
         ORDER BY CASE WHEN m.share_stats THEN weekMinutes ELSE -1 END DESC, u.name ASC`,
        [req.params.id],
      );

      res.json(
        (rows as any[]).map((r) => ({
          userId: r.userId,
          name: r.name,
          shareStats: Boolean(r.shareStats),
          weekHours: r.shareStats ? Number((Number(r.weekMinutes || 0) / 60).toFixed(1)) : null,
        })),
      );
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/quests', requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.sub;
      const [[sessionStats]] = await database.query(
        `SELECT COUNT(*) weekSessions,
                COALESCE(SUM(minutes), 0) weekMinutes,
                COUNT(DISTINCT subject_id) distinctSubjects
         FROM study_sessions
         WHERE user_id=? AND studied_on >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)`,
        [userId],
      );
      const [[cardStats]] = await database.query(
        `SELECT COUNT(*) reviewedCards
         FROM flashcards
         WHERE user_id=? AND last_reviewed_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)`,
        [userId],
      );
      res.json(
        computeWeeklyQuests({
          weekSessions: Number(sessionStats?.weekSessions || 0),
          weekMinutes: Number(sessionStats?.weekMinutes || 0),
          distinctSubjects: Number(sessionStats?.distinctSubjects || 0),
          reviewedCards: Number(cardStats?.reviewedCards || 0),
        }),
      );
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/sessions/import', requireAuth, async (req, res, next) => {
    try {
      const userId = req.user!.sub;
      const rows = (req.body as {
        rows?: { subjectName: string; minutes: number | string; studiedOn: string; category?: string; notes?: string }[];
      })?.rows;
      if (!Array.isArray(rows) || !rows.length) {
        return res.status(400).json({ error: 'rows array is required' });
      }

      const [existingSubjects] = await database.query('SELECT id, name FROM subjects WHERE user_id=?', [userId]);
      const subjectMap = new Map<string, number>(
        (existingSubjects as { id: number; name: string }[]).map((s) => [s.name.toLowerCase(), s.id]),
      );

      let imported = 0;
      let skipped = 0;

      for (const row of rows) {
        const subjectName = String(row.subjectName || '').trim();
        if (!subjectName) {
          skipped += 1;
          continue;
        }
        let subjectId = subjectMap.get(subjectName.toLowerCase());
        if (!subjectId) {
          const [created] = await database.query(
            'INSERT INTO subjects (user_id, name, color, target_hours) VALUES (?, ?, ?, ?)',
            [userId, subjectName.slice(0, 120), '#2563eb', 20],
          );
          subjectId = created.insertId;
          subjectMap.set(subjectName.toLowerCase(), subjectId!);
        }

        const check = validateSession({ subjectId, minutes: row.minutes, studiedOn: row.studiedOn });
        if (!check.valid) {
          skipped += 1;
          continue;
        }
        const category = ['Lecture', 'Practice', 'Revision', 'Project', 'Reading'].includes(String(row.category || ''))
          ? row.category
          : 'Practice';
        await database.query(
          'INSERT INTO study_sessions (user_id, subject_id, topic_id, minutes, category, notes, studied_on) VALUES (?, ?, NULL, ?, ?, ?, ?)',
          [userId, subjectId, Number(row.minutes), category, String(row.notes || '').slice(0, 500), row.studiedOn],
        );
        imported += 1;
      }

      res.status(201).json({ imported, skipped });
    } catch (error) {
      next(error);
    }
  });

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
