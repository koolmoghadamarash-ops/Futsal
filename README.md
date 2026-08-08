# Futsal

A small full-stack **futsal court booking** web app. Browse available courts,
reserve a five-a-side slot, and manage upcoming bookings. Built with an Express
JSON API, a SQLite database, and a dependency-light vanilla-JS frontend.

## Tech stack

- **Runtime:** Node.js 22 (ES modules)
- **API:** [Express](https://expressjs.com/)
- **Database:** [better-sqlite3](https://github.com/WiseLibraries/better-sqlite3) (file-backed, auto-seeded)
- **Frontend:** static HTML/CSS/JS served by Express (no build step)
- **Tests:** built-in `node --test` runner
- **Lint:** ESLint (flat config)

## Getting started

```bash
npm ci        # install dependencies (use `npm install` if you have no lockfile yet)
npm start     # start the server on http://localhost:3000
```

Then open http://localhost:3000 and book a court.

For live-reload during development:

```bash
npm run dev
```

## Project layout

```
server/
  app.js      Express app + REST API (exported for tests)
  db.js       SQLite schema, connection, and idempotent seed data
  server.js   HTTP entrypoint (npm start)
public/
  index.html  UI markup
  styles.css  styling
  app.js      frontend logic (fetches the API)
test/
  api.test.js API tests against an in-memory database
```

The database file lives in the gitignored `data/` directory and is created and
seeded automatically on first run.

## API

| Method   | Path                  | Description                                  |
| -------- | --------------------- | -------------------------------------------- |
| `GET`    | `/api/health`         | Health check                                 |
| `GET`    | `/api/courts`         | List courts                                  |
| `GET`    | `/api/bookings`       | List bookings (optional `?date=YYYY-MM-DD`)  |
| `POST`   | `/api/bookings`       | Create a booking (rejects overlaps)          |
| `DELETE` | `/api/bookings/:id`   | Cancel a booking                             |

Example:

```bash
curl -s http://localhost:3000/api/courts
curl -s -X POST http://localhost:3000/api/bookings \
  -H 'Content-Type: application/json' \
  -d '{"courtId":1,"playerName":"Red Dragons","date":"2026-08-10","startTime":"18:00","durationHours":1.5}'
```

## Scripts

| Script          | Description                          |
| --------------- | ----------------------------------- |
| `npm start`     | Start the production server         |
| `npm run dev`   | Start with file watching            |
| `npm test`      | Run the test suite                  |
| `npm run lint`  | Lint the codebase                   |
