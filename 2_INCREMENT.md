# LearnTrack v2 — Second Iteration Plan (`2_INCREMENT.md`)

With **v1** complete (TypeScript full-stack migration, modular design system, per-user auth/profile, subjects & topics mastery CRUD, Pomodoro timer, paginated study history, and insights/exports), **v2** focuses on **planning, active assessment, motivation, deeper analytics, and power-user polish**.

---

## 1. Feature Summary

### 5 Major Features
1. **Weekly Study Planner & Daily Goals** — Set a daily study target and schedule planned study blocks across a 7-day weekly grid, comparing **Planned vs. Actual** hours with one-click timer launch.
2. **Topic Flashcards & Self-Assessment Mode** — Create Q&A flashcards per topic, run interactive review sessions, and automatically update topic `mastery` scores based on review accuracy.
3. **Subject Workspace: Milestones & Resource Links** — Add syllabus milestones (with due dates and completion checkboxes) and categorized study resource bookmarks (videos, docs, PDFs, repos) inside each subject.
4. **Gamification: XP, Levels & Achievement Badges** — Award XP for study minutes, streaks, and mastery milestones; unlock achievement badges and track weekly challenges.
5. **Advanced Insights: Activity Heatmap, Smart Focus Recommender & Printable Report** — Add a 12-week study consistency heatmap, AI-free heuristic recommendations (neglected subjects & target ETA projections), and a print-ready progress report view.

### 6 Minor Features
1. **Dark Mode & Theme Switcher** — Light / Dark / System theme toggle persisted in `localStorage` via CSS variables in `tokens.css`.
2. **Command Palette (`Ctrl+K` / `Cmd+K`)** — Quick-jump modal to navigate pages, open subjects, start a timer, or export reports.
3. **Session Focus Rating & Study Type Tags** — Tag sessions (`Lecture`, `Practice`, `Revision`, `Project`) and rate focus (`1–5`) to surface productivity patterns in `Insights`.
4. **Browser Notifications for Timer Completion** — Optional Web Notification API alert when a Pomodoro/countdown finishes while the tab is in the background.
5. **Full Account JSON Backup & Import** — Download a complete portable backup of subjects, topics, and sessions, or import a backup JSON safely.
6. **Keyboard Shortcuts & Help Overlay (`?`)** — Quick shortcuts for starting/pausing the timer, opening the command palette, and logging a session.

---

## 2. Modular Sprint Roadmap (Modules 7–11)

### Module 7: Weekly Study Planner & Daily Goals *(Major #1)*
**Goal**: Enable learners to plan upcoming study weeks and track daily goal adherence.

- **Sprint 7.1 — Planner Schema & Backend APIs**
  - Add `daily_goal_minutes` to `users` (default `90`) and create `study_plans` table (`id`, `user_id`, `subject_id`, `topic_id`, `planned_date`, `planned_minutes`, `status` [`planned` | `completed` | `skipped`], `notes`).
  - Add `PATCH /api/auth/goal`, `GET /api/planner?weekStart=YYYY-MM-DD`, `POST /api/planner`, `PATCH /api/planner/:id`, `DELETE /api/planner/:id`.
  - **Done when**: Planner CRUD and weekly Planned-vs-Actual aggregation APIs are tested and passing.

- **Sprint 7.2 — `Planner` Page & `Overview` Daily Goal Ring**
  - Add `Planner` view to `AppShell` with a 7-day weekly grid, "Add study block" modal, status toggles, and "Start timer" action.
  - Add a daily goal progress indicator on `OverviewPage` showing today's logged minutes vs. `daily_goal_minutes`.
  - **Done when**: Users can schedule a week, launch sessions from planned blocks, and track daily goal completion.

---

### Module 8: Active Assessment — Flashcards & Quiz Review *(Major #2)*
**Goal**: Turn topic mastery from manual slider adjustments into active recall & assessment.

- **Sprint 8.1 — Flashcards Schema & Review APIs**
  - Create `flashcards` table (`id`, `user_id`, `topic_id`, `question`, `answer`, `confidence`, `last_reviewed_at`).
  - Add `GET /api/topics/:id/flashcards`, `POST /api/topics/:id/flashcards`, `PATCH /api/flashcards/:id`, `DELETE /api/flashcards/:id`, and `POST /api/topics/:id/review` (records review results and recalculates topic `mastery`).
  - **Done when**: Flashcard CRUD and review-to-mastery calculation endpoints are tested.

- **Sprint 8.2 — Flashcard Deck Manager & Interactive Review Mode**
  - Add a "Flashcards / Review" drawer or modal inside `SubjectsPage` to create/edit cards and run a flip-card self-assessment session (`Got it` / `Needs review`), updating topic mastery on completion.
  - **Done when**: Learners can build decks per topic and complete a review session that updates mastery live.

---

### Module 9: Subject Depth — Milestones, Resources & Backup *(Major #3 + Minor #5)*
**Goal**: Give each subject a complete syllabus checklist, resource hub, and portable data backup.

- **Sprint 9.1 — Milestones & Resource Links (Backend + UI)**
  - Create `subject_milestones` (`id`, `subject_id`, `title`, `due_date`, `completed`) and `subject_resources` (`id`, `subject_id`, `title`, `url`, `kind` [`video` | `article` | `docs` | `book` | `other`]).
  - Add CRUD endpoints scoped to `req.user.sub` and build a **Subject Detail** view/panel in `SubjectsPage` with milestone checklists and clickable resource cards.
  - **Done when**: Users can manage milestones and resource links per subject.

- **Sprint 9.2 — Full Account Backup & Import**
  - Add `GET /api/account/backup` (exports subjects, topics, milestones, resources, and sessions as JSON) and `POST /api/account/restore` (validates and imports subjects/topics/sessions).
  - Wire **Export Backup** and **Import Backup** controls into `SettingsPage`.
  - **Done when**: Learners can export and restore their workspace data cleanly.

---

### Module 10: Gamification & Session Enrichment *(Major #4 + Minor #3)*
**Goal**: Boost learner consistency with XP, badges, and richer session metadata.

- **Sprint 10.1 — Session Tags, Focus Rating & XP Engine**
  - Add `category` (`Lecture` | `Practice` | `Revision` | `Project` | `Reading`) and `focus_rating` (`1–5` nullable) to `study_sessions`.
  - Compute learner XP, level, and unlocked achievement badges (`First Session`, `10h Club`, `50h Scholar`, `7-Day Streak`, `Topic Master`, `Deep Focus`) in `server/src/achievements.ts` + `GET /api/achievements`.
  - **Done when**: Session logging/editing supports category & focus rating, and achievement evaluation is unit-tested.

- **Sprint 10.2 — Achievements UI & Session Form Upgrade**
  - Add category selector and 1–5 focus rating stars/dots to `SessionForm` and `SessionModal`, plus category filter in `HistoryPage`.
  - Display learner level/XP bar and unlocked/locked achievement badges on `OverviewPage` or `InsightsPage`.
  - **Done when**: Learners earn XP, unlock badges, and filter sessions by study category.

---

### Module 11: Advanced Insights & Power-User Polish *(Major #5 + Minors #1, #2, #4, #6)*
**Goal**: Complete v2 analytics visualizations and ship cross-app UX polish.

- **Sprint 11.1 — Consistency Heatmap, Focus Recommender & Print Report**
  - Extend `/api/analytics/summary` with 12-week daily heatmap data, focus-by-category breakdown, and smart subject recommendations (lowest recent activity + target ETA).
  - Add heatmap grid, focus-by-category chart, recommendation cards, and a clean `@media print` progress report layout to `InsightsPage`.
  - **Done when**: `InsightsPage` renders the heatmap, focus breakdown, ETA projections, and prints cleanly.

- **Sprint 11.2 — Dark Mode, Command Palette, Notifications & Shortcuts**
  - Add Dark/Light/System theme variables in `tokens.css` and a theme switcher in `AppShell` & `SettingsPage`.
  - Add `CommandPalette` (`Ctrl+K` / `Cmd+K`), keyboard shortcuts (`?` help modal), and Web Notification API alerts for `StudyTimer` completion.
  - Update `README.md`, `postman/learning-tracker.postman_collection.json`, and run full `typecheck`, `test`, and `build` verification.
  - **Done when**: All v2 features pass `npm run typecheck`, `npm test`, and `npm run build`.
