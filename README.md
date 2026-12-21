# Personalized Learning Progress Tracker & Analytics Platform

An end-to-end full-stack **TypeScript** (React + Express + MySQL) application for planning, recording, assessing, and analyzing learner progress.

## Feature set

- **Authentication & Profile**: JWT-based registration, login, session expiry handling, profile editing (`name`, `email`), and password updates
- **Per-User Curriculum**: Isolated per-learner subjects and topics with starter curriculum seeding on registration
- **Subjects, Topics & Mastery**: Full CRUD for subjects (with color tags and target hours) and topics (with interactive `0–100%` mastery tracking)
- **Focus Timer**: Drift-free timestamp-based timer with `localStorage` persistence, Stopwatch & Countdown/Pomodoro modes (`25m`, `50m`, `5m`), tab title countdown, and completion chime
- **Study Sessions & History**: Session logging, editing, deletion, search, subject/date-range filtering, and pagination
- **Analytics & Insights**: Daily study trend charts, 12-week consistency heatmap, category focus breakdown, smart subject recommendations with target ETA, active & longest study streaks, printable report, and CSV/JSON exports
- **Weekly Study Planner & Daily Goals**: 7-day study block scheduler with Planned vs. Actual tracking and customizable daily study targets
- **Flashcards & Active Recall**: Per-topic Q&A flashcard decks with flip-card self-assessment that updates topic mastery
- **Subject Workspace & Backups**: Syllabus milestones with due dates, categorized resource links, and full JSON account backup/restore
- **Gamification**: XP, learner levels, 6 achievement badges, and weekly quests with bonus XP
- **Exam Readiness & Archiving**: Exam countdowns with readiness scores and semester subject archiving
- **Markdown Study Notes**: Subject/topic-linked notebook with search, pinning, and Markdown preview
- **Spaced Repetition (SM-2)**: Automated flashcard scheduling and a cross-subject "Due Today" review queue
- **Study Groups**: Invite-code cohorts with opt-in weekly leaderboards
- **Power-User UX**: Light/Dark/System theme switcher, Command Palette (`Ctrl+K` / `Cmd+K`), keyboard shortcuts (`?`), CSV session import, and browser timer notifications

## Prerequisites

- Node.js 18 or newer
- MySQL 8 or newer
- MySQL Workbench or the MySQL command-line client

## Local setup

Install dependencies from the repository root:

```powershell
npm install
```

Create the server environment file:

```powershell
copy server\.env.example server\.env
notepad server\.env
```

Set the MySQL credentials and a private JWT secret of at least 32 characters:

```env
PORT=4000
DB_HOST=localhost
DB_PORT=3306
DB_NAME=learning_tracker
DB_USER=root
DB_PASSWORD=your_mysql_password
JWT_SECRET=your_long_random_secret
CLIENT_ORIGIN=http://localhost:5173
```

Do not commit `server/.env`.

## MySQL schema setup

For a fresh database, execute `server/sql/schema.sql`:

```powershell
mysql -u root -p -e "source C:/absolute/path/to/server/sql/schema.sql"
```

If upgrading an earlier database without `subjects.user_id`, run `server/sql/migrations/001_user_subjects.sql`. Registering a new learner account automatically seeds starter subjects and topics for that user.

## Run the application

Start the TypeScript React client and Express API together:

```powershell
npm run dev
```

Open the client at `http://localhost:5173` (Vite proxies `/api` requests to `http://localhost:4000`).

## Verification commands

Run TypeScript typechecking across both workspaces:

```powershell
npm run typecheck
```

Run the server test suite:

```powershell
npm test
```

Build both server and client:

```powershell
npm run build
```

## REST API overview

All routes except health, registration, and login require `Authorization: Bearer <token>`.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | API health check |
| POST | `/api/auth/register` | Create a learner account and seed starter curriculum |
| POST | `/api/auth/login` | Authenticate and receive a JWT |
| GET | `/api/auth/me` | Get the authenticated profile |
| PATCH | `/api/auth/me` | Update profile name and email |
| PATCH | `/api/auth/password` | Change account password |
| GET | `/api/dashboard` | Get dashboard summary, subjects, and recent activity |
| GET | `/api/subjects` | Get user subjects with nested topics and mastery |
| POST | `/api/subjects` | Create a subject |
| PATCH | `/api/subjects/:id` | Update a subject |
| DELETE | `/api/subjects/:id` | Delete a subject |
| POST | `/api/subjects/:id/topics` | Add a topic to a subject |
| PATCH | `/api/topics/:id` | Update topic name or mastery (`0–100`) |
| DELETE | `/api/topics/:id` | Delete a topic |
| GET | `/api/sessions` | Search, filter, and paginate study sessions |
| GET | `/api/sessions/recent` | Get recent sessions |
| POST | `/api/sessions` | Log a study session |
| PATCH | `/api/sessions/:id` | Update a study session |
| DELETE | `/api/sessions/:id` | Delete a study session |
| GET | `/api/analytics/summary?range=7d\|30d\|all` | Get totals, streaks, daily series, heatmap, recommendations, and breakdown |
| GET | `/api/analytics/export?format=csv\|json&range=...` | Download a CSV or JSON report |
| PATCH | `/api/auth/goal` | Update daily study goal (minutes) |
| GET / POST / PATCH / DELETE | `/api/planner` | Manage weekly study blocks |
| GET / POST / PATCH / DELETE | `/api/topics/:id/flashcards` & `/api/flashcards/:id` | Manage topic flashcards |
| POST | `/api/topics/:id/review` | Submit flashcard review & update topic mastery |
| GET / POST / PATCH / DELETE | `/api/subjects/:id/details`, `/milestones`, `/resources` | Manage subject milestones and resource links |
| GET / POST | `/api/account/backup`, `/api/account/restore` | Export or import workspace JSON backup |
| GET | `/api/achievements` | Get learner XP, level, and achievement badges |
| GET | `/api/quests` | Get weekly quests and bonus XP |
| GET / POST / DELETE | `/api/exams` | Manage exams and readiness scores |
| GET / POST / PATCH / DELETE | `/api/notes` | Manage Markdown study notes |
| GET / POST | `/api/flashcards/due`, `/api/flashcards/:id/rate` | Spaced-repetition due queue & SM-2 rating |
| GET / POST / PATCH / DELETE | `/api/groups`, `/join`, `/:id/privacy`, `/:id/leaderboard` | Manage study groups and leaderboards |
| POST | `/api/sessions/import` | Bulk-import study sessions from CSV rows |

## Postman API testing

Import `postman/learning-tracker.postman_collection.json` into Postman, confirm `baseUrl` is `http://localhost:4000`, and run **Register** followed by **Login** to populate the collection `token` variable.
