# TurfMatch MUM — full-stack

```
turfmatch/
├── turf-app/   React (Vite) frontend  → http://localhost:5173
└── backend/    Node + Express + SQLite (sql.js) API → http://localhost:4000/api
```

## Run it (Windows / Mac / Linux)

You need **Node.js 18 or newer** (https://nodejs.org — pick the LTS). Open **two** terminals.

**Terminal 1 — backend**
```
cd backend
npm install
npm start
```
You should see `TurfMatch API running at http://localhost:4000/api`.
The first start creates `backend/data/turfmatch.db` with the sample turfs, players and teams
and an admin account (`admin@turfmatch.com` / `Admin@123`).

**Terminal 2 — frontend**
```
cd turf-app
npm install
npm run dev
```
Open http://localhost:5173.

Keep both terminals running. If the page shows "Can't reach the server", the backend isn't running.

## Accounts
| Role | How to get it |
|------|---------------|
| Player / Captain | Register on the site |
| Turf Admin | Seeded: `admin@turfmatch.com` / `Admin@123`, **or** register as Turf Admin with the invite code `TURF-ADMIN-2026` (change it in `backend/.env`) |

## What the backend does (and enforces on the server)
- **Login:** passwords are hashed with bcrypt; login returns a signed JWT (7 days).
- **RBAC:** every route checks the role on the server. A player calling the "add turf" API gets `403`
  even if they edit the React code.
- **No double booking:** the database has a unique index on active (turf, date, slot); a second booking gets `409`.
  Cancelling frees the slot.
- **Past slots:** rejected by the server using the `APP_TIMEZONE` clock (Asia/Kolkata).
- **Offers & requests:** only the invited player can accept a captain's offer; only the team's captain can accept a
  join request. Accepting adds the person to the roster; a full team refuses. Sample profiles (no account) can be
  answered by the sender, which powers the "Demo:" buttons.
- **Ratings:** 1–5 stars, one per person per target, no self-rating; averages are recalculated on the server.
- **Privacy:** other people's bookings appear only as "slot taken"; contact phone is stored with the team.

## API summary (`/api`)
| Method & path | Who | Purpose |
|---|---|---|
| `POST /auth/register`, `POST /auth/login`, `GET /auth/me` | public / any | accounts |
| `GET /turfs` | public | list turfs |
| `POST /turfs`, `PUT /turfs/:id`, `DELETE /turfs/:id` | admin | manage turfs |
| `GET /bookings`, `POST /bookings`, `POST /bookings/:id/cancel` | logged in | book / cancel (owner or admin) |
| `GET /players`, `POST /players` | public / player | solo-player profiles |
| `GET /teams`, `POST /teams`, `DELETE /teams/:id`, `DELETE /teams/:id/members/:mid` | public / captain | teams & roster |
| `GET /connections`, `POST /connections`, `PATCH /connections/:id` | logged in | offers, join requests, match requests, accept/decline/rated |
| `POST /ratings` | logged in | rate a player or team |

## Useful commands (in `backend/`)
- `npm test` — runs 13 end-to-end API checks on a throw-away database
- `npm run reset` — deletes the database (it is re-seeded on the next start)
- `npm run dev` — restarts the server automatically when you edit code

## Notes
- The database is SQLite running through `sql.js` (pure JavaScript/WebAssembly), so `npm install` needs **no C++ compiler**. It is saved to `backend/data/turfmatch.db` after every change.
- The AI recommendations (players, opponents, nearby turfs) still run in the browser, using data from the API.
- Data from the earlier localStorage version is not migrated; the database starts fresh.
- For deployment: set a strong `JWT_SECRET`, set `CORS_ORIGIN` to your site, and set `VITE_API_URL` before `npm run build`.
