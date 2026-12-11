import mysql from 'mysql2/promise';
import 'dotenv/config';

export const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'learning_tracker',
  waitForConnections: true,
  connectionLimit: 10,
});

export async function ensureSchema(): Promise<void> {
  const [subjectCols] = await pool.query<mysql.RowDataPacket[]>(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'subjects' AND COLUMN_NAME = 'user_id'`,
  );

  if (subjectCols.length === 0) {
    await pool.query('ALTER TABLE subjects ADD COLUMN user_id INT NULL AFTER id');
    const [users] = await pool.query<mysql.RowDataPacket[]>('SELECT id FROM users ORDER BY id LIMIT 1');
    if (users.length > 0) {
      await pool.query('UPDATE subjects SET user_id = ? WHERE user_id IS NULL', [users[0].id]);
    } else {
      await pool.query('DELETE FROM subjects WHERE user_id IS NULL');
    }
    await pool.query('ALTER TABLE subjects MODIFY COLUMN user_id INT NOT NULL');
    await pool.query(
      'ALTER TABLE subjects ADD CONSTRAINT fk_subjects_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE',
    );
  }

  const [goalCols] = await pool.query<mysql.RowDataPacket[]>(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'daily_goal_minutes'`,
  );

  if (goalCols.length === 0) {
    await pool.query('ALTER TABLE users ADD COLUMN daily_goal_minutes INT NOT NULL DEFAULT 90 AFTER role');
  }

  await pool.query(
    `CREATE TABLE IF NOT EXISTS study_plans (
      id INT PRIMARY KEY AUTO_INCREMENT,
      user_id INT NOT NULL,
      subject_id INT NOT NULL,
      topic_id INT NULL,
      planned_date DATE NOT NULL,
      planned_minutes INT NOT NULL,
      status ENUM('planned', 'completed', 'skipped') NOT NULL DEFAULT 'planned',
      notes VARCHAR(300),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
      FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE SET NULL
    )`,
  );

  await pool.query(
    `CREATE TABLE IF NOT EXISTS flashcards (
      id INT PRIMARY KEY AUTO_INCREMENT,
      user_id INT NOT NULL,
      topic_id INT NOT NULL,
      question VARCHAR(400) NOT NULL,
      answer VARCHAR(1000) NOT NULL,
      confidence TINYINT NOT NULL DEFAULT 0,
      last_reviewed_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE
    )`,
  );

  await pool.query(
    `CREATE TABLE IF NOT EXISTS subject_milestones (
      id INT PRIMARY KEY AUTO_INCREMENT,
      user_id INT NOT NULL,
      subject_id INT NOT NULL,
      title VARCHAR(200) NOT NULL,
      due_date DATE NULL,
      completed BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
    )`,
  );

  await pool.query(
    `CREATE TABLE IF NOT EXISTS subject_resources (
      id INT PRIMARY KEY AUTO_INCREMENT,
      user_id INT NOT NULL,
      subject_id INT NOT NULL,
      title VARCHAR(180) NOT NULL,
      url VARCHAR(500) NOT NULL,
      kind ENUM('video', 'article', 'docs', 'book', 'other') NOT NULL DEFAULT 'article',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
    )`,
  );

  const [sessionCols] = await pool.query<mysql.RowDataPacket[]>(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'study_sessions' AND COLUMN_NAME IN ('category', 'focus_rating')`,
  );
  const existingSessionCols = new Set(sessionCols.map((c) => String(c.COLUMN_NAME)));
  if (!existingSessionCols.has('category')) {
    await pool.query(
      "ALTER TABLE study_sessions ADD COLUMN category ENUM('Lecture', 'Practice', 'Revision', 'Project', 'Reading') NOT NULL DEFAULT 'Practice' AFTER minutes",
    );
  }
  if (!existingSessionCols.has('focus_rating')) {
    await pool.query('ALTER TABLE study_sessions ADD COLUMN focus_rating TINYINT NULL AFTER category');
  }
}
