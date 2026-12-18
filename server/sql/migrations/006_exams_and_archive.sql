-- Migration 006: Subject archiving and exams table
USE learning_tracker;

ALTER TABLE subjects
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE AFTER target_hours;

CREATE TABLE IF NOT EXISTS exams (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  subject_id INT NOT NULL,
  title VARCHAR(180) NOT NULL,
  exam_date DATE NOT NULL,
  weight_percent TINYINT NOT NULL DEFAULT 100,
  target_score TINYINT NOT NULL DEFAULT 80,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
);
