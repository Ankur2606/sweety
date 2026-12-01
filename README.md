# Sweety

Sweety is a small web app for people with diabetes. You record up to four blood glucose readings a day and look at daily, month to date and monthly reports.

Stack: Node.js and Express API, PostgreSQL, React (Vite) frontend.

Live demo: https://sweety-glucose-tracker.netlify.app (log in with `demo@sweety.app` and `demo12345`, or sign up). The demo runs on Netlify with a hosted PostgreSQL database.

Screenshots of the main flows are in `screenshots/` (local run) and `screenshots/live/` (the hosted app).

## What it does

* Sign up and log in. Passwords are hashed with bcrypt (the `bcryptjs` package, same algorithm, no native build step). Each user only sees their own readings.
* Add, view, edit and delete readings. A reading has a date, a time slot (Morning (fasting), After breakfast, After lunch, After dinner) and a value in mg/dl.
* Validation, on both the server and the form, with the exact messages from the brief:
  * "Please enter a glucose value."
  * "Value must be between 40 and 600 mg/dl."
  * "You already have an After lunch reading for this date."
  * "You can add only 4 readings per day."
  * "Date cannot be in the future."
* Reports: highest, lowest, average (rounded to 1 decimal) and the number of readings, with a friendly empty state.

| Report | Range for a selected date of 15 Oct 2026 |
| --- | --- |
| Daily | 15 Oct 2026 (also lists each reading with its slot) |
| Month to date | 1 Oct to 15 Oct 2026 |
| Last month | 1 Sep to 30 Sep 2026 |

Bonus tasks done: pagination on `GET /api/readings` (`?page=1&limit=20`), a line chart on the month to date and last month reports, a `docker-compose.yml` that starts PostgreSQL and the app, and React Testing Library tests for the reading form.

## Install

You need Node.js 20 or newer and a PostgreSQL database.

```bash
git clone <this repo>
cd sweety
npm run install:all
cp .env.example server/.env     # then edit the values
```

## Set up the database

Option 1, you already have PostgreSQL. Create a database and put its connection string in `server/.env`:

```bash
createdb sweety
# DATABASE_URL=postgres://postgres:postgres@localhost:5432/sweety
npm run migrate
```

Option 2, Docker:

```bash
docker compose up db -d
# DATABASE_URL=postgres://sweety:sweety@localhost:5432/sweety
npm run migrate
```

Option 3, no Docker and no install. This downloads a private PostgreSQL build and starts it on port 54329:

```bash
npm run db:local
# DATABASE_URL=postgres://postgres:postgres@localhost:54329/sweety
```

Create the demo user with sample readings:

```bash
npm run seed
```

The demo login is `demo@sweety.app` with password `demo12345`. The seed adds about 70 days of readings, so the daily, month to date and last month reports all have data.

## Run the server, client and tests

```bash
npm run server      # API on http://localhost:4000
npm run client      # React app on http://localhost:5173 (proxies /api to the server)
npm test            # server tests, then client tests
```

The server tests run against a real PostgreSQL database named `sweety_test`. Point them somewhere else with `TEST_DATABASE_URL`. Create the database first (`createdb sweety_test`) or use `npm run db:local`, which creates both databases.

For a production style run, build the client and let the server serve it:

```bash
npm run build
npm start           # http://localhost:4000
```

Or with Docker: `docker compose up --build`.

## Environment variables

Everything is listed in `.env.example`: `DATABASE_URL`, `DATABASE_SSL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `APP_TIMEZONE`, `PORT`.

## API

| Method | Path | Notes |
| --- | --- | --- |
| POST | /api/auth/register | name, email, password |
| POST | /api/auth/login | email, password, returns a token |
| GET | /api/readings | `?date=YYYY-MM-DD&page=1&limit=20` |
| POST | /api/readings | date, slot, value |
| PUT | /api/readings/:id | same body as POST |
| DELETE | /api/readings/:id | |
| GET | /api/reports/daily | `?date=YYYY-MM-DD` |
| GET | /api/reports/mtd | month to date |
| GET | /api/reports/monthly | the whole previous month |

Slots are `morning_fasting`, `after_breakfast`, `after_lunch`, `after_dinner`. All routes except register and login need `Authorization: Bearer <token>`.

## Project layout

```
server/   Express API, schema, seed script, tests
client/   React app (Vite), tests
netlify/  Serverless entry point used for the Netlify deployment
```

## Notes

Assumptions

* "Today" is decided in the timezone set by `APP_TIMEZONE` (default Asia/Kolkata), so a reading logged late in the evening is not rejected as a future date.
* The month to date report runs from the 1st of the selected date's month up to the selected date. The monthly report is the whole calendar month before the selected date's month.
* When a day already has four readings, the "maximum 4 readings per day" message is shown first. With four fixed slots this can only be hit when the slot rule is bypassed, but both rules are enforced and tested.
* Editing a reading cannot move it onto a slot that is already taken that day. Saving a reading onto its own slot is fine.
* Average is rounded to one decimal place. Highest, lowest and count come straight from the stored values.
* Login tokens are JWTs kept in local storage. That is fine for a small demo, see below for what I would change.

What I would improve with more time

* Keep the token in an httpOnly cookie, add rate limiting on login, and email verification.
* Add a doctor role that can see assigned patients, and a reminder job for days with fewer than four readings.
* Put the report maths in SQL aggregates for very large histories, and cache the results.
* Add end to end browser tests for the main flows, and a CI workflow that runs both test suites.
* Accessibility pass on the chart (a table view for screen readers) and unit toggle for mmol/L.
