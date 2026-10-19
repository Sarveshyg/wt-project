CREATE DATABASE IF NOT EXISTS learning_tracker;
USE learning_tracker;

CREATE TABLE IF NOT EXISTS users (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL DEFAULT '',
  role ENUM('student', 'instructor', 'admin') NOT NULL DEFAULT 'student',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255) NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS role ENUM('student', 'instructor', 'admin') NOT NULL DEFAULT 'student';

CREATE TABLE IF NOT EXISTS subjects (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  color VARCHAR(20) NOT NULL DEFAULT '#2563eb',
  target_hours DECIMAL(6,2) NOT NULL DEFAULT 20
);

CREATE TABLE IF NOT EXISTS topics (
  id INT PRIMARY KEY AUTO_INCREMENT,
  subject_id INT NOT NULL,
  name VARCHAR(160) NOT NULL,
  mastery TINYINT NOT NULL DEFAULT 0,
  FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS study_sessions (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  subject_id INT NOT NULL,
  topic_id INT,
  minutes INT NOT NULL,
  notes VARCHAR(500),
  studied_on DATE NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
  FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE SET NULL
);

INSERT IGNORE INTO subjects (id, name, color, target_hours) VALUES
  (1, 'Web Technology', '#2563eb', 30), (2, 'Computer Networks', '#7c3aed', 20), (3, 'Database Systems', '#059669', 24);
INSERT IGNORE INTO topics (id, subject_id, name, mastery) VALUES
  (1, 1, 'HTML, CSS & Bootstrap', 78), (2, 1, 'JavaScript & DOM', 62), (3, 1, 'React & Node.js', 45),
  (4, 2, 'HTTP and Network Models', 70), (5, 3, 'SQL and Normalization', 55);
