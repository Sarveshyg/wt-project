-- Migration 001: Scope subjects to individual users
USE learning_tracker;

ALTER TABLE subjects
  ADD COLUMN IF NOT EXISTS user_id INT NULL AFTER id;

-- If you have existing subjects without a user, assign them to the first user before adding FK:
-- UPDATE subjects SET user_id = (SELECT id FROM users ORDER BY id LIMIT 1) WHERE user_id IS NULL;

ALTER TABLE subjects
  MODIFY COLUMN user_id INT NOT NULL,
  ADD CONSTRAINT fk_subjects_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
