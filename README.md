# Personalized Learning Progress Tracker & Analytics Platform

An end-to-end CS3215 Web Technology project for planning, recording, assessing, and analyzing learner progress.

## Feature set

- JWT-based registration, login, and protected learner data
- Responsive React dashboard with HTML5 forms and Bootstrap styling
- Live study session timer with Start, Pause, Reset, and Use Duration actions
- Study-session logging with subject, topic, date, duration, and notes
- Subject mastery tracking with target hours and completion percentages
- Analytics filters for the last 7 days, last 30 days, and all time
- Active study streak and total study-hours analytics
- Downloadable CSV and JSON progress reports
- REST APIs for authentication, dashboard data, subjects, topics, sessions, analytics, and exports
- Postman collection for API testing

## CS3215 syllabus mapping

| Unit | Syllabus area | Project implementation |
| --- | --- | --- |
| I | HTML5, CSS3, Bootstrap, JSON | Semantic dashboard layout, responsive CSS, Bootstrap utilities, JSON API payloads |
| II | JavaScript, forms, DOM/events, Postman | React state/events, timer controls, HTML5 validation, Postman collection and scripts |
| V | React components, JSX, state, props, forms | Auth screen, dashboard, timer, session form, analytics controls, reusable stat and form components |
| VI | Node.js, NPM, Express, file system | Express REST API, middleware, JWT auth, MySQL access, `fs`/`path` report export |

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

## MySQL schema import

Using MySQL Workbench:

1. Connect to the local MySQL server.
2. Open `server/sql/schema.sql`.
3. Execute the complete file.

Using the MySQL command-line client from the repository root:

```powershell
mysql -u root -p -e "source C:/absolute/path/to/server/sql/schema.sql"
```

The schema creates the `learning_tracker` database and seeds subjects and topics. Register a learner account through the application after the schema is imported.

## Run the application

Start the React client and Express API together:

```powershell
npm run dev
```

Open the client at `http://localhost:5173`. The API listens at `http://localhost:4000` by default, and its health endpoint is `http://localhost:4000/api/health`.

## Verification commands

Run the server test suite:

```powershell
npm test
```

Build the React client:

```powershell
npm run build
```

Check whitespace errors before committing:

```powershell
git diff --check
```

## REST API overview

All routes except health, registration, and login require `Authorization: Bearer <token>`.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | API health check |
| POST | `/api/auth/register` | Create a learner account |
| POST | `/api/auth/login` | Authenticate and receive a JWT |
| GET | `/api/auth/me` | Get the authenticated profile |
| GET | `/api/dashboard` | Get dashboard summary, subjects, and recent activity |
| GET | `/api/subjects` | Get subjects with topics |
| POST | `/api/subjects` | Create a subject |
| PATCH | `/api/subjects/:id` | Update a subject |
| DELETE | `/api/subjects/:id` | Delete a subject |
| POST | `/api/sessions` | Log a study session |
| GET | `/api/sessions/recent` | Get recent sessions |
| GET | `/api/analytics/summary?range=7d` | Get filtered analytics |
| GET | `/api/analytics/export?format=csv&range=30d` | Download a CSV report |
| GET | `/api/analytics/export?format=json&range=all` | Download a JSON report |

## Postman API testing

The collection is stored at `postman/learning-tracker.postman_collection.json`.

1. Open Postman.
2. Select Import and choose `postman/learning-tracker.postman_collection.json`.
3. Open the collection variables and set `baseUrl` to `http://localhost:4000` for this project’s default server port. The collection template defaults to `http://localhost:5000` and can be changed if the API is configured to use port 5000.
4. Run Register once with a unique email.
5. Run Login; its Postman test script saves the returned JWT into the collection `token` variable.
6. Run the protected requests in order. Create Subject saves `subjectId`, and Log Study Session saves `sessionId`.
7. Run the analytics and export requests to inspect filtered reports.
8. Run Delete Subject last because it removes the subject and its dependent topics and sessions through the MySQL foreign-key cascade.

The collection includes health, dashboard, authentication, subject/topic CRUD, study sessions, analytics, and CSV/JSON export requests.
