# Vesper API

REST API and real-time notification server for [Vesper](https://vesper-phi-five.vercel.app/), a dark, minimal social platform. Built with Express 5, MongoDB/Mongoose, JWT cookies, and Socket.IO.

**Live client:** [vesper-phi-five.vercel.app](https://vesper-phi-five.vercel.app/) · **Frontend repository:** [Tocxiseifo/vesper](https://github.com/Tocxiseifo/vesper)

## Screenshots

This is an API-only repository, so there is no UI screenshot. The client it serves is shown in the [Vesper web screenshot](https://github.com/Tocxiseifo/vesper/blob/main/docs/screenshots/vesper-home.webp) and at the live demo above.

## Features

- Registration and login with bcrypt password hashing
- Short-lived access JWT and long-lived refresh JWT stored in HttpOnly cookies
- Authenticated and optional-auth middleware for feed, profile, and comment routes
- Posts, feed, likes, comments, and author post queries
- Follow/unfollow with follower and following lists
- Notifications for follows, likes, and comments, with unread counts and pagination
- Real-time notification delivery over authenticated Socket.IO connections
- Cookie-based CORS configuration for a separate front-end origin

## Architecture

```text
Next.js client (Vercel)
   │  /api/* and /socket.io same-origin rewrites
   ▼
Express 5 app ──► routes ──► controllers ──► Mongoose models ──► MongoDB Atlas
   │
   └── Socket.IO server ◄── authenticated polling connection
             │
             └── onlineUser Map(userId → socketId) ──► emits "notification"
```

- Routes are split by resource under `src/routes/`; controllers hold request logic and models define schemas.
- `verifyUser` reads `accessToken` from HttpOnly cookies and attaches the user document to `req.user`.
- Login stores `accessToken` (1 day) and `refreshToken` (30 days) in cookies. Logout clears both cookies and removes the stored refresh token.
- Socket.IO authenticates connections with the same `accessToken` cookie and emits a `notification` event only to the recipient's socket.
- Notifications are persisted before delivery, so offline users receive them on their next fetch.

## Tech Stack

| Area | Tools |
|---|---|
| Runtime | Node.js, ES modules |
| Framework | Express 5 |
| Database | MongoDB, Mongoose 8 |
| Authentication | JSON Web Tokens, bcryptjs, cookie-parser |
| Realtime | Socket.IO 4 |
| Cross-origin support | CORS, dotenv |

## Folder Structure

```text
vesper-api/
├── index.js                  # App entry: env validation, CORS, DB, HTTP + Socket.IO
├── scripts/                  # One-time database index migration
├── src/
│   ├── controllers/          # auth, user, post, notification handlers
│   ├── middleware/           # verifyUser, verifyUserOptional, socket auth
│   ├── models/               # user, post, comment, like, follow, notification
│   ├── routes/               # /api/auth, /api/users, /api/posts, /api/notifications
│   └── socket/               # Socket.IO setup and online user map
├── .env.example
└── package.json
```

## Project Structure

- **Entry point:** `index.js` validates required environment variables before importing the app configuration, enables credentialed CORS for `CLIENT_ORIGIN`, connects to MongoDB, mounts route groups under `/api`, and starts the HTTP server used by Socket.IO.
- **Routes:** one router per resource. Auth is applied at the route level with `verifyUser`; read-only post/comment endpoints use `verifyUserOptional`.
- **Controllers:** validate request bodies, enforce ownership/self-action rules, update counters, create notification records, and return JSON responses.
- **Models:** Mongoose schemas for `user`, `post`, `comment`, `like`, `follow`, and `notification`. A compound unique index on follow records allows many follows per user while preventing duplicates.
- **Realtime layer:** `src/socket/socket.js` registers authenticated sockets and maintains an in-memory `userId → socketId` map.

## Installation

### Prerequisites

- Node.js 20 or newer (tested on Node 24)
- npm
- A MongoDB connection string (local MongoDB or MongoDB Atlas)

### Run locally

```bash
git clone https://github.com/Tocxiseifo/vesper-api.git
cd vesper-api
npm install
cp .env.example .env
npm start
```

The API listens on `http://localhost:3300` by default. Start the [Vesper web client](https://github.com/Tocxiseifo/vesper) on `http://localhost:3000` next.

On PowerShell, create the env file with `Copy-Item .env.example .env`.

For development with automatic restart: `node --watch index.js`.

### Existing databases: follow-index migration

Databases created before the follow-model fix may still contain old single-field unique indexes (`follower_1` and `following_1`). MongoDB does not remove indexes just because the schema changed, so those indexes must be dropped once or users will only be able to follow one account. With `MONGODB_URL` loaded from `.env`, run:

```bash
npm run sync:follow-indexes
```

The script drops only the two legacy indexes and then ensures the compound `(follower, following)` unique index exists. It is safe to run more than once.

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `MONGODB_URL` | Yes | MongoDB connection string. Startup exits if it is missing. |
| `JWT_SECRET_KEY` | Yes | Secret used to sign and verify access, refresh, and Socket.IO tokens. Startup exits if it is missing. |
| `CLIENT_ORIGIN` | Yes | Exact front-end origin allowed by CORS and Socket.IO, for example `http://localhost:3000`. No trailing slash/wildcard. |
| `PORT` | No | HTTP port. Defaults to `3300`. |
| `NODE_ENV` | No | Set to `production` to use `Secure` + `SameSite=None` cookies. |

Never commit the real `.env` file or real secrets.

### `.env.example`

```dotenv
MONGODB_URL=mongodb://127.0.0.1:27017/vesper
JWT_SECRET_KEY=replace-with-a-long-random-secret
CLIENT_ORIGIN=http://localhost:3000
PORT=3300
NODE_ENV=development
```

## API

Base path: `/api`. Authenticated routes require the `accessToken` cookie returned by login. Responses use JSON; errors generally return `{ "msg": "..." }` or `{ "message": "..." }`.

### Auth

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Create an account |
| `POST` | `/api/auth/login` | Public | Log in and set auth cookies |
| `GET` | `/api/auth/me` | Cookie | Return the current user |
| `POST` | `/api/auth/logOut` | Cookie | Clear cookies and revoke the refresh token |

### Posts and comments

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `POST` | `/api/posts` | Cookie | Create a post (`content`, optional `Image[]`) |
| `GET` | `/api/posts/feed` | Cookie | Fetch feed posts |
| `GET` | `/api/posts/:id` | Optional | Fetch one post |
| `PATCH` | `/api/posts/:id` | Cookie | Edit an owned post |
| `DELETE` | `/api/posts/:id` | Cookie | Delete an owned post |
| `POST` / `DELETE` | `/api/posts/like/:id` | Cookie | Like or unlike a post |
| `POST` | `/api/posts/comment/:id` | Cookie | Add a comment |
| `GET` | `/api/posts/comment/:id` | Optional | List comments for a post |
| `PATCH` / `DELETE` | `/api/posts/comment/:id` | Cookie | Edit or delete an owned comment |

### Users and follows

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `PATCH` | `/api/users/me` | Cookie | Update the signed-in user's `username`, `displayName`, and `bio` |
| `GET` | `/api/users/:username` | Cookie | Fetch a profile |
| `GET` | `/api/users/:username/post` | Cookie | Fetch an author's posts |
| `GET` | `/api/users/:id/followers` | Cookie | Fetch follower records |
| `GET` | `/api/users/:id/following` | Cookie | Fetch following records |
| `POST` | `/api/users/:id/follow` | Cookie | Follow a user |
| `DELETE` | `/api/users/:id/follow` | Cookie | Unfollow a user |

### Notifications and Socket.IO

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/notifications?page=1&limit=20` | Cookie | Paginated notifications, unread count, total pages |
| `PATCH` | `/api/notifications/:notificationId/read` | Cookie | Mark one notification as read |
| `PATCH` | `/api/notifications/read-all` | Cookie | Mark all notifications as read |

Socket.IO uses the default namespace on the API origin. The browser must connect through the front-end rewrite with credentials. After a successful handshake, the server emits `notification` events containing the populated notification document to the recipient's active socket.

## Engineering Decisions

- **HttpOnly cookie sessions:** tokens are not stored in `localStorage`, reducing exposure to cross-site scripting. The Next.js proxy keeps cookies first-party.
- **Compound follow index:** uniqueness is enforced on the `(follower, following)` pair rather than on each field separately, so a user can follow multiple accounts and have multiple followers. Existing databases need the one-time `npm run sync:follow-indexes` migration described above.
- **Persisted notifications before emit:** real-time events are a delivery optimization, not the source of truth. The notification list is fetched from MongoDB.
- **In-memory socket registry:** the `onlineUser` map is simple for a single instance. A multi-instance deployment should replace it with a Socket.IO adapter backed by Redis.
- **Optional auth middleware:** public post/comment reads work for guests while signed-in users still receive `likedByMe` and related flags.

## Known Limitations

- There is no automated test suite; `npm test` exits with an error.
- Access tokens are not refreshed by a dedicated `/refresh` endpoint; after the one-day access cookie expires, the user must log in again.
- Socket.IO presence is stored in process memory and will not work across multiple server instances without a shared adapter.
- Input validation and error shapes are handled per controller rather than through a shared validation layer.
- CORS allows one configured origin and does not add rate limiting or security headers such as Helmet.
- No license file is included; `package.json` declares `ISC`, which should be confirmed and added as a `LICENSE` file before redistribution.

## Future Improvements

- Add Vitest/Jest + Supertest integration tests for auth, feed, follow, and notification flows.
- Add a request-validation layer (for example Zod or express-validator) and consistent error responses.
- Implement refresh-token rotation and a `POST /api/auth/refresh` endpoint.
- Add Helmet, rate limiting on auth routes, and request logging with secrets redacted.
- Add a Socket.IO Redis adapter for horizontal scaling.
- Add a GitHub Actions workflow for syntax checks, tests, and deployment checks.
- Add OpenAPI/Swagger documentation.

## License

No `LICENSE` file is currently included. `package.json` declares `ISC`; confirm that choice and add the license text before redistribution.

## Contact

**Seif Ahmad** — Full-Stack Software Engineer, Alexandria, Egypt

- Email: [seifahmad200811@gmail.com](mailto:seifahmad200811@gmail.com)
- LinkedIn: [linkedin.com/in/seif-venom-19646a438](https://www.linkedin.com/in/seif-venom-19646a438)
- Portfolio: [my-new-portfolio-gamma-eight.vercel.app](https://my-new-portfolio-gamma-eight.vercel.app/)
