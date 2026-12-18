# LearnTrack v3 — Third Iteration Plan (`3_INCREMENT.md`)

With **v1** (TypeScript foundation, auth, subjects/topics, timer, history, insights) and **v2** (weekly planner, flashcards, milestones/resources, backup/restore, XP/badges, heatmap, dark mode, command palette) complete, **v3** introduces **exam readiness, rich study notes, spaced-repetition scheduling, peer study groups, weekly quests, and power-user refinements**.

---

## 1. Feature Summary

### 5 Major Features
1. **Exam & Deadline Countdown Tracker with Readiness Score** — Track upcoming exams/assessments per subject with live day countdowns, target scores, and a computed **Readiness Score** (blending topic mastery, milestone completion, and logged hours).
2. **Markdown Study Notes & Notebook** — Create, pin, search, and preview Markdown study notes linked to subjects and topics.
3. **Study Groups & Peer Accountability** — Activate `users.role` (`student`, `instructor`, `admin`) with invite-code study groups, opt-in weekly leaderboards, and shared group goals.
4. **Spaced-Repetition (SM-2) Flashcard Scheduling & Daily Review Queue** — Upgrade flashcards with `interval_days`, `ease_factor`, and `next_review_at` to power a cross-subject **"Due Today" Review Queue**.
5. **Weekly Quests & Week-over-Week Progress Digest** — Dynamic weekly challenges with bonus XP rewards plus a *This Week vs. Last Week* comparison digest in `InsightsPage`.

### 5 Minor Features
1. **Custom Pomodoro Presets & Auto-Break Flow** — Configurable focus/break durations in `StudyTimer` with one-click transition into a break countdown.
2. **CSV Study Session Import** — Upload and preview a CSV of historical study sessions in `SettingsPage` to bulk-import records.
3. **Subject Archiving** — Archive completed semester subjects (`is_archived`) to keep active views focused while preserving historical analytics.
4. **History Focus Filter, Sorting & "Log Again"** — Filter `HistoryPage` by minimum focus rating, sort by date/duration, and duplicate any past session with one click.
5. **Client Unit Test Suite** — Add automated tests for client timer calculations, date utilities, and API error handling alongside server tests.

---

## 2. Modular Sprint Roadmap (Modules 12–16)

### Module 12: Exam Countdown & Readiness Score *(Major #1 + Minor #3)*
**Goal**: Connect syllabus progress to upcoming exams and allow archiving finished subjects.

- **Sprint 12.1 — Exams Schema, Subject Archiving & Readiness API**
  - Add `is_archived BOOLEAN NOT NULL DEFAULT FALSE` to `subjects` and create `exams` table (`id`, `user_id`, `subject_id`, `title`, `exam_date`, `weight_percent`, `target_score`).
  - Add `GET /api/exams`, `POST /api/exams`, `PATCH /api/exams/:id`, `DELETE /api/exams/:id`, and `GET /api/exams/readiness` (computes readiness `%` per exam from topic mastery, milestone completion, and hours logged vs. target).
  - Support `archived` toggle on `PATCH /api/subjects/:id` and filter archived subjects out of active `Overview`/`Planner` lists by default.
  - **Done when**: Exam CRUD, readiness scoring, and subject archiving endpoints are tested and passing.

- **Sprint 12.2 — Exam Countdown UI & Archive Controls**
  - Add an **Upcoming Exams** widget to `OverviewPage` and an **Exams** section in `PlannerPage` with countdown badges and readiness meters.
  - Add Archive/Unarchive toggle and "Show archived" filter to `SubjectsPage`.
  - **Done when**: Learners can track exam countdowns/readiness and archive completed subjects cleanly.

---

### Module 13: Markdown Study Notes & Notebook *(Major #2 + Minor #1)*
**Goal**: Give learners a dedicated place to write and search structured study notes, and upgrade timer presets.

- **Sprint 13.1 — Notes Schema & Backend APIs**
  - Create `study_notes` table (`id`, `user_id`, `subject_id`, `topic_id`, `title`, `content`, `pinned`, `updated_at`).
  - Add `GET /api/notes` (filter by `subjectId`, `topicId`, `q`), `POST /api/notes`, `PATCH /api/notes/:id`, `DELETE /api/notes/:id`.
  - **Done when**: Notes CRUD and search APIs are tested and scoped to `req.user.sub`.

- **Sprint 13.2 — `Notes` Page & Custom Timer Presets**
  - Build `NotesPage.tsx` (added to `AppShell` and `CommandPalette`) with subject/topic tagging, pin toggle, search, and clean Markdown preview.
  - Enhance `StudyTimer.tsx` with customizable focus/break presets saved in `localStorage` and a one-click "Start Break" prompt after a focus block finishes.
  - **Done when**: Learners can manage Markdown study notes and customize Pomodoro focus/break presets.

---

### Module 14: Spaced-Repetition (SM-2) Review Queue *(Major #4 + Minor #4)*
**Goal**: Automate flashcard review scheduling and enrich session history controls.

- **Sprint 14.1 — SM-2 Scheduling & Due Queue APIs**
  - Extend `flashcards` with `interval_days`, `ease_factor`, `repetitions`, and `next_review_at`.
  - Implement SM-2 scheduling helper (`server/src/spacedRepetition.ts`), `GET /api/flashcards/due` (cross-subject due cards), and `POST /api/flashcards/:id/rate` (`again` | `hard` | `good` | `easy`).
  - Add `minFocus` and `sort` (`date_desc`, `date_asc`, `minutes_desc`) query params to `GET /api/sessions`.
  - **Done when**: SM-2 scheduling math, due-queue API, and history sorting/focus filtering are unit-tested.

- **Sprint 14.2 — Daily Review Queue UI & History "Log Again"**
  - Add a **"Due Today"** review queue banner/modal on `SubjectsPage` and `OverviewPage` with 4-level recall buttons (`Again`, `Hard`, `Good`, `Easy`).
  - Add minimum focus filter, sort selector, and one-click **Log again** action to `HistoryPage`.
  - **Done when**: Learners can clear their daily spaced-repetition queue and re-log/filter sessions effortlessly.

---

### Module 15: Study Groups & Peer Accountability *(Major #3)*
**Goal**: Enable collaborative study cohorts using invite codes and opt-in leaderboards.

- **Sprint 15.1 — Study Groups Schema & Membership APIs**
  - Create `study_groups` (`id`, `name`, `description`, `invite_code`, `owner_id`, `created_at`) and `study_group_members` (`group_id`, `user_id`, `share_stats`, `joined_at`).
  - Add `GET /api/groups`, `POST /api/groups`, `POST /api/groups/join`, `PATCH /api/groups/:id/privacy`, `DELETE /api/groups/:id/leave`, and `GET /api/groups/:id/leaderboard` (weekly study hours + streak for members with `share_stats = true`).
  - **Done when**: Group creation, invite-code joining, privacy opt-out, and leaderboard APIs are tested.

- **Sprint 15.2 — `Study Groups` Page & Leaderboard UI**
  - Build `GroupsPage.tsx` (create group, copy invite code, join via code, view weekly leaderboard, toggle stat sharing).
  - Wire `Groups` into `AppShell`, `App.tsx`, and `CommandPalette`.
  - **Done when**: Learners can collaborate in study groups with privacy-respecting weekly leaderboards.

---

### Module 16: Weekly Quests, Progress Digest, CSV Import & Client Tests *(Major #5 + Minors #2, #5)*
**Goal**: Complete v3 with weekly quests, week-over-week digest, CSV session import, and client test coverage.

- **Sprint 16.1 — Weekly Quests, Week-over-Week Digest & CSV Import APIs**
  - Add `GET /api/quests` (evaluates 4 weekly quests with bonus XP) and extend `GET /api/analytics/summary` with `weekComparison` (`thisWeekMinutes`, `lastWeekMinutes`, `sessionsDelta`, `avgFocusDelta`).
  - Add `POST /api/sessions/import` to validate and bulk-import parsed CSV session rows.
  - **Done when**: Quests, week-over-week digest, and CSV import APIs are tested.

- **Sprint 16.2 — Digest UI, CSV Importer, Client Tests & Final Docs**
  - Add **Weekly Quests** and **This Week vs. Last Week Digest** cards to `InsightsPage`.
  - Add **CSV Session Import** modal/upload to `SettingsPage`.
  - Add client unit tests (`client/test/*.test.ts`) for timer formatting, date helpers, and API client behavior, and update `README.md` + `postman/learning-tracker.postman_collection.json`.
  - **Done when**: `npm run typecheck`, `npm test`, and `npm run build` pass across both workspaces.
