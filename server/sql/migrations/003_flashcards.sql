-- Migration 003: Topic flashcards table
USE learning_tracker;

CREATE TABLE IF NOT EXISTS flashcards (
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
);
