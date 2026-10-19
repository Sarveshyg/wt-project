# Personalized Learning Progress Tracker & Analytics Platform

An end-to-end Web Technology course project for tracking learning goals, study sessions, topic mastery, and analytics.

## Syllabus alignment

- **HTML5/CSS3/Bootstrap concepts:** semantic responsive dashboard UI.
- **JavaScript/DOM/events/forms:** interactive React forms and client-side validation.
- **REST/Postman:** Express REST API under `/api`.
- **Node.js/Express:** server, middleware, and database access.
- **MySQL:** relational schema in `server/sql/schema.sql`.
- **React:** reusable components, props, state, effects, routing-ready page structure.

## Run locally

1. Install Node.js 18+ and MySQL 8+.
2. Run `npm install`.
3. Copy `server/.env.example` to `server/.env` and set MySQL credentials.
4. Create a database and run `server/sql/schema.sql`.
5. Run `npm run dev`.
6. Open `http://localhost:5173`.

The API runs on `http://localhost:4000`. Create an account from the sign-in screen; learner data is protected by JWT authentication.

## Authentication API

- `POST /api/auth/register` — create a student account.
- `POST /api/auth/login` — receive a two-hour bearer token.
- `GET /api/auth/me` — retrieve the signed-in profile.

Dashboard, subjects, and study-session endpoints require `Authorization: Bearer <token>`.
