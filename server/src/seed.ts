import type { DatabaseClient } from './types.js';

interface StarterSubject {
  name: string;
  color: string;
  targetHours: number;
  topics: { name: string; mastery: number }[];
}

const STARTER_CURRICULUM: StarterSubject[] = [
  {
    name: 'Web Technology',
    color: '#2563eb',
    targetHours: 30,
    topics: [
      { name: 'HTML, CSS & Responsive Design', mastery: 40 },
      { name: 'JavaScript & DOM', mastery: 30 },
      { name: 'React & Node.js', mastery: 20 },
    ],
  },
  {
    name: 'Computer Networks',
    color: '#7c3aed',
    targetHours: 20,
    topics: [{ name: 'HTTP and Network Models', mastery: 35 }],
  },
  {
    name: 'Database Systems',
    color: '#059669',
    targetHours: 24,
    topics: [{ name: 'SQL and Normalization', mastery: 25 }],
  },
];

export async function seedStarterCurriculum(database: DatabaseClient, userId: number): Promise<void> {
  for (const subject of STARTER_CURRICULUM) {
    const [result] = await database.query(
      'INSERT INTO subjects (user_id, name, color, target_hours) VALUES (?, ?, ?, ?)',
      [userId, subject.name, subject.color, subject.targetHours],
    );
    const subjectId = result?.insertId;
    if (!subjectId) continue;

    for (const topic of subject.topics) {
      await database.query('INSERT INTO topics (subject_id, name, mastery) VALUES (?, ?, ?)', [
        subjectId,
        topic.name,
        topic.mastery,
      ]);
    }
  }
}
