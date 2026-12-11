# LearnTrack — Project Analysis & Implementation Plan

## 1. Current State & Gap Analysis

### What Exists Today
- **Backend (`server/`)**: Express + MySQL2 REST API with JWT auth (`register`, `login`, `me`), dashboard aggregation, basic subject CRUD (`GET/POST/PATCH/DELETE /api/subjects`), session creation & recent list (`POST /api/sessions`, `GET /api/sessions/recent`), analytics summary (`7d`, `30d`, `all`), and CSV/JSON export.
- **Frontend (`client/`)**: Single-file React app (`client/src/main.jsx`) + `timer.jsx` + minified `styles.css` / `responsive.css`, with an auth screen, 4 stat cards, subject progress cards, a recent sessions table, a basic stopwatch timer, and a session form.
- **Database (`server/sql/schema.sql`)**: `users`, `subjects`, `topics`, `study_sessions` tables with seed data.
- **Tests (`server/test/`)**: 7 unit tests (`analytics`, `auth`, `validation`) using `node:test`.

### Key Bugs, Gaps & UI Problems Identified
1. **Monolithic & Unstyled/Broken UI**:
   - `client/src/main.jsx` crams all components and API logic into 28 dense lines; `styles.css` and `responsive.css` are minified one-liners.
   - Bootstrap 5.3.3 CDN is loaded in `index.html` but unused.
   - Sidebar links (`My subjects`, `Study history`, `Insights`), `View all →`, and subject card `•••` menus are dead/non-functional.
   - Mobile layout (`<= 620px`) hides the sidebar (`aside { display: none }`) with no replacement navigation.
   - Hardcoded `"Good morning"` greeting, no loading skeletons, no toast notifications, no confirmation dialogs.
2. **Incomplete Core Features**:
   - **Subjects & Topics**: No UI to create/edit/delete subjects; `subjects` are global instead of per-user (`user_id` missing); **Topics CRUD and Mastery updates are completely missing** on both backend and frontend.
   - **Study Sessions**: No edit or delete (`PATCH/DELETE /api/sessions/:id`); no full Study History page, pagination, search, or filtering.
   - **Session Form Bug**: Changing `subjectId` does not clear `topicId`, allowing cross-subject topic submission; backend doesn't verify `subjectId`/`topicId` ownership or date bounds.
   - **Timer Limitations**: Uses `setInterval` counter (drifts in background tabs), loses state on refresh, lacks Pomodoro/countdown mode.
   - **Analytics Bugs**: `activeStreakDays()` counts consecutive days from the *last logged session* even if it was months ago (not anchored to today/yesterday); `writeAnalyticsExport()` resolves `server/exports` relative to `process.cwd()` (creating `server/server/exports` when run from `server/`) and leaves orphaned files on disk; no time-series/chart endpoints for the `Insights` view.
   - **Auth & Profile**: No profile edit or password change; 401 token expiry isn't handled gracefully on the client; `VITE_API_URL` isn't configured (hardcoded `http://localhost:4000/api`).

---

## 2. Modular Sprint Roadmap

Execution is divided into **Module 0 (TypeScript & Stack Setup)** plus **6 feature modules**, each with **2–3 focused sprints** to take every module to 100% completion.

---

### Module 0: Full-Stack TypeScript & Tech Stack Foundation
**Goal**: Migrate the entire client and server to strict TypeScript and add essential developer/UI tooling before building out new features.

- **Sprint 0.1 — TypeScript Migration & Stack Setup**
  - Add `typescript`, `tsx`, and `@types/*` packages across `server/` and `client/`, plus `lucide-react` for crisp UI icons.
  - Add `tsconfig.json` for `client/` and `server/`, and update `package.json` scripts (`dev`, `build`, `test`, `typecheck`).
  - Migrate all `server/src/*.js` and `server/test/*.test.js` files to `.ts` with strict types for DB models, Express requests/responses, and analytics payloads.
  - Migrate `client/src/main.jsx`, `client/src/timer.jsx`, and `client/index.html` entry to `.tsx` with typed API helpers.
  - **Done when**: `npm run typecheck`, `npm test`, and `npm run build` all pass with zero TypeScript errors.

---

### Module 1: Foundation, Architecture & UI Design System
**Goal**: Replace the monolithic frontend and broken/minified CSS with a clean, maintainable component architecture, responsive shell, and cohesive design system.

- **Sprint 1.1 — Frontend Architecture, API Client & Design System**
  - Refactor `client/src/main.jsx` into structured folders: `api/`, `components/`, `pages/`, `hooks/`, `styles/`.
  - Configure Vite proxy / `VITE_API_URL` environment variable instead of hardcoded `http://localhost:4000/api`.
  - Remove unused Bootstrap CDN from `client/index.html` and unminify/rewrite CSS into clean design tokens (`tokens.css`, `global.css`, `components.css`) with consistent typography, spacing, elevation, and color variables.
  - Build reusable UI primitives: `Button`, `Card`, `Modal`, `Toast` notifications, `Badge`, `EmptyState`, and `Skeleton`.
  - **Done when**: App builds cleanly with modular files, unified design tokens, and reusable UI primitives.

- **Sprint 1.2 — App Shell, Client Routing & Responsive Navigation**
  - Implement view navigation state/routing for: `Overview`, `My Subjects`, `Study History`, `Insights`, and `Settings`.
  - Replace hardcoded `"Good morning"` with time-of-day greeting; wire up `Overview` quick links (`View all →`, etc.).
  - Fix mobile & tablet navigation: add a responsive top bar + slide-out drawer (or bottom tab bar on `< 620px`) so all views and sign-out remain accessible on every screen size.
  - **Done when**: All sidebar/mobile navigation items switch views cleanly across desktop, tablet, and mobile viewports.

---

### Module 2: Authentication, User Profile & Multi-Tenant Security
**Goal**: Harden auth flows, add profile management, and isolate learner data per user.

- **Sprint 2.1 — Auth UX & Token Lifecycle**
  - Enhance `AuthScreen` with inline validation, loading/disabled submit states, and password visibility toggle.
  - Centralize API fetch wrapper to intercept `401` responses, clear expired tokens, and return the user to `AuthScreen` with a clear session-expired notice.
  - **Done when**: Auth forms have full validation/loading UX and expired/invalid JWTs cleanly reset session state.

- **Sprint 2.2 — User Profile, Settings & Per-User Data Isolation**
  - Database migration: add `user_id` to `subjects` (with FK to `users`) and seed starter subjects/topics automatically when a new user registers.
  - Backend: add `PATCH /api/auth/me` (update name/email), `PATCH /api/auth/password` (verify current password, update hash), and scope all subject/topic queries to `req.user.sub`.
  - Frontend: build the `Settings / Profile` view for updating profile details and changing password.
  - **Done when**: Users have isolated subjects/topics and can manage their profile & password from the UI.

---

### Module 3: Curriculum — Subjects, Topics & Mastery Assessment
**Goal**: Complete full CRUD for subjects and topics, including interactive mastery tracking and a dedicated `My Subjects` view.

- **Sprint 3.1 — Subject CRUD (Backend + UI)**
  - Fix `GET /api/subjects` to return structured subjects (including `targetHours`, logged minutes, and nested `topics[]`).
  - Wire up an **Add Subject** modal and subject card `•••` action menu (Edit name/color/target hours, Delete with confirmation modal).
  - **Done when**: Users can create, edit, and delete subjects from both `Overview` and `My Subjects` with immediate UI updates.

- **Sprint 3.2 — Topic CRUD & Mastery Tracking**
  - Backend: add `POST /api/subjects/:id/topics`, `PATCH /api/topics/:id` (name, mastery `0–100`), and `DELETE /api/topics/:id` with ownership checks.
  - Frontend: add inline topic creation, renaming, deletion, and an interactive mastery slider/stepper (`0–100%`) per topic.
  - **Done when**: Topic mastery is no longer static seed data—users can manage topics and update mastery scores live.

- **Sprint 3.3 — `My Subjects` Page & Curriculum Planning**
  - Build the complete `My Subjects` page with search/sort, subject detail expansion, overall curriculum completion summary, and a "Log session for this subject" quick action.
  - **Done when**: `My Subjects` is a complete curriculum management workspace.

---

### Module 4: Study Sessions & Focus Timer
**Goal**: Make session recording, editing, and focus timing accurate, resilient, and searchable.

- **Sprint 4.1 — Focus Timer Overhaul**
  - Rewrite `StudyTimer` to calculate elapsed time from timestamps (`Date.now()`) rather than `setInterval` ticks so backgrounded tabs stay accurate.
  - Persist active timer state in `localStorage` so page reloads don't lose an active session.
  - Add **Stopwatch** and **Pomodoro / Countdown** modes (configurable focus/break presets), browser tab title timer display, optional subject/topic pre-selection, and completion chime/toast.
  - **Done when**: Timer is drift-free, refresh-safe, supports Pomodoro & Stopwatch modes, and pre-fills `SessionForm`.

- **Sprint 4.2 — Session CRUD, Validation & `Study History` Page**
  - Fix `SessionForm` bug: reset `topicId` when `subjectId` changes; add submit loading state and clearer validation.
  - Backend: strengthen `validateSession` (check `subjectId` ownership, `topicId` belongs to `subjectId`, `1 <= minutes <= 1440`, valid `studiedOn` date not in the future); add `PATCH /api/sessions/:id`, `DELETE /api/sessions/:id`, and paginated/filterable `GET /api/sessions` (`subjectId`, `from`, `to`, `q`, `page`, `limit`).
  - Frontend: build the `Study History` page with search, subject/date filters, pagination, and edit/delete actions (also available on recent sessions in `Overview`).
  - **Done when**: Users can log, search, filter, edit, and delete study sessions across `Overview` and `Study History`.

---

### Module 5: Analytics, Insights & Reporting
**Goal**: Fix analytics accuracy bugs, add time-series & visualization endpoints, and build the `Insights` page.

- **Sprint 5.1 — Analytics Engine Fixes & Time-Series API**
  - Fix `activeStreakDays()` in `server/src/analytics.js` so streaks require a session today or yesterday (and handle timezone/date keys consistently).
  - Fix `writeAnalyticsExport()` path resolution (resolve relative to `import.meta.dirname` instead of `process.cwd()`) and clean up generated export files after `res.download()`.
  - Extend `GET /api/analytics/summary` to include `dailySeries` (minutes per day for the selected range), `longestStreakDays`, and `topicMasterySummary`.
  - **Done when**: Streak math, export file handling, and time-series analytics data are accurate and tested.

- **Sprint 5.2 — `Insights` Page & Visual Charts**
  - Build the `Insights` page featuring clean, responsive SVG/CSS data visualizations (no heavy chart library needed, or lightweight custom SVG):
    - Daily study trend bar chart (`7d` / `30d` / `all`).
    - Subject time allocation breakdown.
    - Study consistency / activity heatmap or streak summary.
    - Goal pacing cards (hours remaining vs. target, average daily pace).
  - Polish CSV/JSON export buttons with loading state and toast confirmation.
  - **Done when**: `Insights` provides actionable visual analytics and reliable CSV/JSON exports.

---

### Module 6: Testing, Quality & Documentation
**Goal**: Ensure reliability across backend, frontend, API collection, and project docs.

- **Sprint 6.1 — Backend Integration Tests & Code Quality**
  - Add comprehensive `node:test` coverage for all new routes and edge cases (user isolation, topic CRUD, session edit/delete, streak anchor logic, validation errors).
  - Add lint/format scripts (`eslint` or `node --check` + formatting consistency) across workspaces.
  - **Done when**: `npm test` passes with full coverage of core and new backend modules.

- **Sprint 6.2 — Frontend Verification, Postman & Documentation**
  - Add frontend utility/component tests or build-time checks (`npm run build` + unit tests for timer/date/API helpers).
  - Update `postman/learning-tracker.postman_collection.json` with all new endpoints (profile, topics, session edit/delete, paginated history).
  - Update `README.md` with the final feature list, schema migration notes, and API reference.
  - **Done when**: Build, tests, Postman collection, and `README.md` are all verified and up to date.
