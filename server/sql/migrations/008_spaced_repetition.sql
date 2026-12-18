-- Migration 008: SM-2 spaced repetition columns on flashcards
USE learning_tracker;

ALTER TABLE flashcards
  ADD COLUMN IF NOT EXISTS interval_days INT NOT NULL DEFAULT 0 AFTER confidence,
  ADD COLUMN IF NOT EXISTS ease_factor DECIMAL(4,2) NOT NULL DEFAULT 2.50 AFTER interval_days,
  ADD COLUMN IF NOT EXISTS repetitions INT NOT NULL DEFAULT 0 AFTER ease_factor,
  ADD COLUMN IF NOT EXISTS next_review_at TIMESTAMP NULL AFTER repetitions;
