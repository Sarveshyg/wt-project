-- Migration 005: Session category and focus_rating columns
USE learning_tracker;

ALTER TABLE study_sessions
  ADD COLUMN IF NOT EXISTS category ENUM('Lecture', 'Practice', 'Revision', 'Project', 'Reading') NOT NULL DEFAULT 'Practice' AFTER minutes,
  ADD COLUMN IF NOT EXISTS focus_rating TINYINT NULL AFTER category;
