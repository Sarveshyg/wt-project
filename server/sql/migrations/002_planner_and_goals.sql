-- Migration 002: Daily study goal and weekly study_plans table
USE learning_tracker;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS daily_goal_minutes INT NOT NULL DEFAULT 90 AFTER role;

CREATE TABLE IF NOT EXISTS study_plans (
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
);
