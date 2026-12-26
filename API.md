# API Reference and End-to-End Flows

Base URL for local development: `http://localhost:5000`. All paths below are relative to the server. JSON request bodies use `Content-Type: application/json`. IDs are MongoDB ObjectId strings.

## Authentication

For protected routes, send `Authorization: Bearer <access-token>`. The auth middleware verifies the JWT, checks the account exists and is not blocked, then exposes its ID and role to the route. Admin routes also require role `admin`.

### Sign in and account setup

1. Frontend obtains a Google Identity credential.
2. Call `POST /api/auth/google` with `{ "credential": "<google-id-token>" }`.
3. Existing accounts receive `{ token, user }`. New accounts receive `{ needsSetup: true, setupToken, email, suggestedUsername }`.
4. New accounts call `POST /api/auth/google/complete` with `{ "setupToken": "...", "username": "...", "password": "..." }`. A successful request returns HTTP 201 with `{ token, user }`.
5. Use the returned access token on protected APIs.

`POST /api/auth/signup` is intentionally disabled and returns HTTP 403. Google verification is required for account creation. The verified email `admin@ashishdev.com` gets the admin role during Google signup.

### Auth endpoints

| Method and path | Access | Body / query | Result |
| --- | --- | --- | --- |
| `POST /api/auth/signup` | Public | None required | `403`; directs clients to Google signup |
| `POST /api/auth/login` | Public | `{ identifier }` or `{ email }` or `{ username }`, plus `password` | `{ token, user }`; blocked account returns `403` |
| `POST /api/auth/google` | Public | `{ credential }` | Existing user: `{ token, user }`; new user: setup token payload |
| `POST /api/auth/google/complete` | Public with setup token | `{ setupToken, username, password }` | Creates account and returns `{ token, user }`; username min 3 chars, password min 6 |
| `PATCH /api/auth/me` | User | `{ username }` | `{ user }`; email is fixed to verified Google email |
| `PATCH /api/auth/me/password` | User | `{ oldPassword, newPassword, confirmNewPassword }` | `{ message }`; new password min 6 chars |

JWTs last 7 days. There is no refresh or server-side logout endpoint; client logout means deleting the stored token. `user` in auth responses contains `id`, `username`, `email`, `role`, `isBlocked`, and `lastLogin`.

## DSA question catalog and progress

These topic routes use `Question`, `UserProgress`, and (where noted) `CompletionHistory`. Their `GET /` responses are arrays of question records with a user-specific `completed` boolean. Marking complete uses `PATCH /:id` with `{ "completed": true }`; unmark with `false`.

| Prefix | Topic behavior | Extra endpoints |
| --- | --- | --- |
| `/api/questions` | All questions; optional `?topic=<topic>` | `/stats/summary`, `/stats/activity`, `/migrate/timestamps` |
| `/api/dp-questions` | Defaults to topics beginning with `DP`; optional `?topic=<exact topic>` | `/progress/summary` |
| `/api/linkedlist-questions` | `LinkedList` topic | `/stats`, `/stats/summary` |
| `/api/string-questions` | `String` topic | `/stats/summary` |
| `/api/recursion-questions` | `Recursion` topic | `/stats/summary`, `/stats/activity` |
| `/api/bit-manipulation-questions` | Bit manipulation topic | `/stats/summary`, `/stats/activity` |
| `/api/stack-queues-questions` | Stack and queues topic | `/stats/summary`, `/stats/activity` |
| `/api/sliding-window-questions` | Sliding window topic | `/stats/summary`, `/stats/activity` |
| `/api/heaps-questions` | Heaps topic | `/stats/summary`, `/stats/activity` |
| `/api/greedy-questions` | Greedy topic | `/stats/summary`, `/stats/activity` |
| `/api/graphs-questions` | Graphs topic | `/stats/summary`, `/stats/activity` |

All listed question endpoints require authentication. The array route is the general all-question route; other paths select a topic. The router source should be treated as authoritative where a topic spelling or stored topic name differs from its URL label.

### Common question flow

1. `GET <topic-prefix>` loads catalog entries and current completion state for the caller.
2. `PATCH <topic-prefix>/:id` changes that caller's completion state.
3. `GET <topic-prefix>/stats/summary` gives totals and completion counts when implemented for that topic.
4. Where present, `GET <topic-prefix>/stats/activity` returns `{ "YYYY-MM-DD": count }` for the caller's activity heatmap.

Question patch response shapes vary: some return the question with `completed`; others return `{ message, completed }`. Most question routes record one history row per question/day when setting `completed: true` and retain history on unmark. DP, LinkedList, and several other legacy handlers do not all share the exact same update sequence; check the route before relying on `completionCount` or history semantics. Completion-history writes are not a transaction with progress writes.

`GET /api/questions/stats/summary` returns `{ total, completed, easyCompleted, mediumCompleted, hardCompleted }` across the catalog. Topic summary handlers usually return the same shape, except DP returns `{ totalQuestions, completedQuestions, percentage, topicProgress }`, and LinkedList's summary includes remaining and difficulty breakdowns.

`GET /api/questions/stats/activity` returns counts by UTC date key. `POST /api/questions/migrate/timestamps` sets a missing `completedAt` for the signed-in user's completed progress rows; it is an authenticated maintenance endpoint and is not admin-only.

## Core concepts

All `/api/core-concepts` routes require authentication.

| Method and path | Body / query | Result |
| --- | --- | --- |
| `GET /api/core-concepts?topic=&subTopic=` | Optional filters | Concepts with caller-specific `completed` |
| `GET /api/core-concepts/topics` | None | Array of distinct topic names |
| `GET /api/core-concepts/subtopics/:topic` | Topic path parameter | Array of subtopic names |
| `PATCH /api/core-concepts/:id` | `{ completed: boolean }` | `{ message, completed }` |
| `GET /api/core-concepts/progress/summary?topic=` | Optional topic filter | `{ total, completed, percentage }` |
| `POST /api/core-concepts` | `{ topic, subTopic, name, youtubeLink?, notesLink? }` | HTTP 201 and created concept |

The create route currently requires login but does not apply admin-role middleware despite its comment describing admin use.

## Reviews

| Method and path | Access | Body / query | Result |
| --- | --- | --- | --- |
| `POST /api/website` | User | `{ rating: 1..5, review }` (also accepts `reviewText`) | Saves or updates the caller's review |
| `GET /api/website` | Public | None | `{ success, count, reviews }` newest first |
| `GET /api/website/stats` | Public | None | Average rating, total reviews, and 1–5 star distribution |
| `DELETE /api/reviews/:reviewId` | User, owner only | None | Deletes caller's review |

The POST endpoint upserts one review per user. A user cannot delete someone else's review.

## Leaderboard

These endpoints are public and count `CompletionHistory` rows, which represent question/day activity rather than only currently completed questions.

| Method and path | Result |
| --- | --- |
| `GET /api/leaderboard` | `{ success, totalUsers, leaderboard }` |
| `GET /api/leaderboard/detailed` | Same envelope, with `userId` and `joinedAt` fields |
| `GET /api/leaderboard/user/:userId` | One user's completion-history count and join date |

Leaderboard output currently includes usernames and email addresses. The endpoints have no period filter or pagination.

## Anonymous analytics

`POST /api/analytics/visit` is public and rate-limited separately. Body fields: `{ path, timezone, referrer }`. It responds `204` immediately and stores the visit asynchronously. Query strings and fragments are removed from `path`; only the referrer hostname is stored. A day-salted visitor hash is derived from request IP and user agent. Country is recorded only when supported CDN country headers are present.

## Admin API

Every `/api/admin` route and every `/api/admin/questions` route requires a valid admin JWT.

### Admin traffic analytics

`GET /api/admin/analytics` accepts one of:

- `?period=today|7d|30d|90d`
- `?from=YYYY-MM-DD&to=YYYY-MM-DD`
- `?date=YYYY-MM-DD` (legacy single-day form)

Default is today. The response includes `from`, `to`, timezone and retention metadata, page-view totals, unique visitors, series, locations, pages, and up to 50 recent visits. Single days have hourly buckets; ranges have daily buckets. Requested windows are clamped to retained dates.

### Admin question management

Both `/api/admin/questions` and the legacy duplicate endpoints under `/api/admin` manage the same question collection.

| Method and path | Body / query | Result |
| --- | --- | --- |
| `GET /api/admin/questions?topic=&search=` | `topic=all` means all; `search` matches name/topic | `{ questions, topics }` |
| `POST /api/admin/questions` | `{ name, topic, difficulty, leetcodeLink?, gfgLink?, sequenceNo? }` | HTTP 201 with question |
| `PATCH /api/admin/questions/:id` | Full question fields as above | Updated question |
| `DELETE /api/admin/questions/:id` | None | Deletes question and its user progress and completion history |

`/api/admin/questions` is implemented in `adminQuestions.router.js`. Equivalent admin aliases are `GET/POST /api/admin/questions`, `PATCH/DELETE /api/admin/questions/:id` in `admin.router.js`.

### Admin user management

| Method and path | Body | Result |
| --- | --- | --- |
| `GET /api/admin/users` | None | Users without password hashes, with current progress and activity fields |
| `PATCH /api/admin/users/:id` | Optional `username`, `email`, `role`, `password` | Updated user without password hash |
| `PATCH /api/admin/users/:id/block` | None | Toggles blocked state and returns `{ message, isBlocked }` |
| `DELETE /api/admin/users/:id` | None | Deletes user and their UserProgress records |

Admins cannot edit, block, or delete themselves through these routes. Only the main admin email `admin@ashishdev.com` can edit, block, or delete another admin. Deleting a user currently does not delete that user's completion history or reviews.

## Shared server endpoints and errors

| Method and path | Access | Result |
| --- | --- | --- |
| `GET /` | Public | Basic server-running message |
| `GET /health` | Public | `{ status: "ok", timestamp }` |

Common failures use JSON `{ message }`; some routes also return `{ success: false, ... }` or include an `error` string. Typical status codes are `400` invalid input, `401` missing/invalid authentication, `403` blocked/forbidden, `404` missing record, `409` signup conflict, `413` oversized JSON body, and `500` server/database failure. The central error handler returns a generic message for uncaught server errors.

## Complete application flows

### Learner practice flow

```text
Google sign-in/setup -> access token -> fetch topic questions -> toggle completion
  -> fetch topic summary/activity -> public leaderboard reflects completion history
```

### Core concepts flow

```text
Fetch topics/subtopics -> fetch concepts -> PATCH completion -> fetch summary
```

### Review flow

```text
Fetch public reviews/stats -> signed-in user submits or edits own review
  -> optional owner-only delete
```

### Admin flow

```text
Admin Google login -> list/filter users and questions -> manage catalog/accounts
  -> inspect analytics window
```

## Route source map

The definitive mounted route table is in `server.js`. Authentication and admin checks are in `middleware/auth.js` and `middleware/isAdmin.js`; endpoint behavior lives in the corresponding `routes/*.router.js` file.
