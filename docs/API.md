# API Reference

Base URL: `http://localhost:5000/api` (or `https://<your-deployment>/api`)

A ready-to-use Postman collection is in [`postman/HelpDesk.postman_collection.json`](postman/HelpDesk.postman_collection.json).
Its login requests store the token in a collection variable automatically.

## Conventions

### Authentication

Log in (or register) to get a JWT. Then send it in **either**:

- the `Authorization: Bearer <token>` header (API clients, Postman), or
- the `access_token` cookie, which login/register set automatically (`httpOnly`, `SameSite=Lax`, `Secure` in
  production) and which browsers send for you.

The token lifetime is `JWT_EXPIRES_IN` (default 1 day).

### Response envelope

```jsonc
// success
{ "success": true, "data": { ... }, "meta": { "page": 1, "limit": 10, "total": 42, "totalPages": 5 } }

// error
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": [{ "field": "title", "message": "Title must be at least 5 characters" }]
  }
}
```

`meta` is only present on paginated lists. `details` is only present on validation errors.

### Status codes and error codes

| HTTP | `code` examples                                                                 | Meaning                                  |
| ---- | ------------------------------------------------------------------------------- | ---------------------------------------- |
| 200  | —                                                                               | OK                                       |
| 201  | —                                                                               | Created                                  |
| 204  | —                                                                               | Deleted (no body)                        |
| 400  | `VALIDATION_ERROR`, `INVALID_JSON`, `INVALID_ASSIGNEE`                          | Bad input                                |
| 401  | `UNAUTHORIZED`, `INVALID_TOKEN`, `INVALID_CREDENTIALS`                          | Not logged in / bad token or credentials |
| 403  | `FORBIDDEN`                                                                     | Logged in but role not allowed           |
| 404  | `TICKET_NOT_FOUND`, `NOTIFICATION_NOT_FOUND`, `ROUTE_NOT_FOUND`                 | Missing, or not yours                    |
| 409  | `EMAIL_TAKEN`, `TICKET_LOCKED`, `TICKET_CLOSED`, `INVALID_STATUS_TRANSITION`, `STATUS_UNCHANGED`, `CONCURRENT_MODIFICATION` | Conflicts with the current state |
| 413  | `PAYLOAD_TOO_LARGE`                                                             | Body over 100 KB                         |
| 429  | `RATE_LIMITED`                                                                  | Too many requests                        |
| 500  | `INTERNAL_ERROR`                                                                | Unexpected error (details hidden in production) |

### Enumerations

| Field      | Values                                                           |
| ---------- | ---------------------------------------------------------------- |
| `role`     | `user`, `admin`                                                  |
| `status`   | `open`, `in_progress`, `resolved`, `closed`                      |
| `priority` | `low`, `medium`, `high`, `urgent`                                |
| `category` | `technical`, `billing`, `account`, `feature_request`, `general`  |

---

## Endpoints overview

| Method | Path                               | Access              | Description                          |
| ------ | ---------------------------------- | ------------------- | ------------------------------------ |
| GET    | `/health`                          | public              | Liveness + database status           |
| POST   | `/auth/register`                   | public              | Create a user account                |
| POST   | `/auth/login`                      | public              | Log in                               |
| POST   | `/auth/logout`                     | public              | Clear the auth cookie                |
| GET    | `/auth/me`                         | authenticated       | Current user                         |
| GET    | `/tickets`                         | authenticated       | List tickets (own / all for admins)  |
| POST   | `/tickets`                         | authenticated       | Create a ticket                      |
| GET    | `/tickets/stats`                   | authenticated       | Dashboard statistics                 |
| GET    | `/tickets/:id`                     | owner or admin      | Ticket details                       |
| PATCH  | `/tickets/:id`                     | owner (open) or admin | Update ticket fields / assignment  |
| DELETE | `/tickets/:id`                     | owner (open) or admin | Delete a ticket                    |
| PATCH  | `/tickets/:id/status`              | admin               | Change the status                    |
| GET    | `/tickets/:id/comments`            | owner or admin      | List comments                        |
| POST   | `/tickets/:id/comments`            | owner or admin      | Add a comment                        |
| GET    | `/tickets/:id/activity`            | owner or admin      | Ticket timeline (activity log)       |
| GET    | `/notifications`                   | authenticated       | My notifications                     |
| PATCH  | `/notifications/:id/read`          | recipient           | Mark one as read                     |
| PATCH  | `/notifications/read-all`          | authenticated       | Mark all as read                     |
| GET    | `/users`                           | admin               | List users                           |
| GET    | `/activity`                        | admin               | Global activity log                  |

---

## Health

### `GET /health`

```json
{ "success": true, "data": { "status": "ok", "database": "up", "uptime": 123 } }
```

Returns `503` with `"database": "down"` when MongoDB is unreachable.

---

## Auth

### `POST /auth/register`

| Field      | Type   | Rules                                                     |
| ---------- | ------ | --------------------------------------------------------- |
| `name`     | string | 2–80 characters                                           |
| `email`    | string | valid email, stored lowercase, unique                     |
| `password` | string | 8–72 characters, at least one letter and one number       |

Any other field (e.g. `role`) is ignored, so public registration always creates a `user`.

```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Jane Doe","email":"jane@example.com","password":"Secret123"}'
```

`201 Created`, and the `access_token` cookie is set:

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "6650f0c2a1b2c3d4e5f60718",
      "name": "Jane Doe",
      "email": "jane@example.com",
      "role": "user",
      "createdAt": "2026-11-26T09:00:00.000Z",
      "updatedAt": "2026-11-26T09:00:00.000Z"
    },
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

Errors: `400 VALIDATION_ERROR`, `409 EMAIL_TAKEN`, `429 RATE_LIMITED`.

### `POST /auth/login`

```json
{ "email": "john@example.com", "password": "User@12345" }
```

`200 OK` with the same shape as register. A wrong password and an unknown email both return
`401 INVALID_CREDENTIALS` with the message `"Invalid email or password"`.

### `POST /auth/logout`

Clears the cookie. Returns `200` `{ "data": { "message": "Logged out successfully" } }`.

### `GET /auth/me`

Returns `{ "data": { "user": { ... } } }`. Errors: `401 UNAUTHORIZED` (no token), `401 INVALID_TOKEN`
(malformed, expired, or the user no longer exists).

---

## Tickets

### Ticket object

```json
{
  "id": "6650f1d3a1b2c3d4e5f60720",
  "ticketNumber": "TKT-1001",
  "title": "Unable to reset my password",
  "description": "I requested a reset link three times but the email never arrives.",
  "category": "account",
  "priority": "high",
  "status": "in_progress",
  "createdBy": { "id": "6650f0c2a1b2c3d4e5f60718", "name": "John Carter", "email": "john@example.com", "role": "user" },
  "assignedTo": { "id": "6650f0c2a1b2c3d4e5f60719", "name": "Sarah Support", "email": "sarah@helpdesk.com", "role": "admin" },
  "commentCount": 2,
  "resolvedAt": null,
  "closedAt": null,
  "createdAt": "2026-11-26T09:05:00.000Z",
  "updatedAt": "2026-11-26T09:20:00.000Z"
}
```

### `GET /tickets`

Users only ever get their own tickets. Admins get all tickets.

| Query        | Type / values                                                       | Default     |
| ------------ | ------------------------------------------------------------------- | ----------- |
| `page`       | integer ≥ 1                                                         | `1`         |
| `limit`      | integer 1–100                                                       | `10`        |
| `status`     | status enum                                                         | —           |
| `priority`   | priority enum                                                       | —           |
| `category`   | category enum                                                       | —           |
| `q`          | text (≤ 100 chars), searches title, description and ticket number   | —           |
| `sortBy`     | `createdAt`, `updatedAt`, `priority`, `title`, `ticketNumber`       | `createdAt` |
| `order`      | `asc`, `desc`                                                       | `desc`      |
| `createdBy`  | user id (**admin only**)                                            | —           |
| `assignedTo` | admin id or `unassigned` (**admin only**)                           | —           |

`sortBy=priority` sorts by urgency (`urgent > high > medium > low`), not alphabetically.

```bash
curl "http://localhost:5000/api/tickets?status=open&priority=urgent&sortBy=priority&page=1&limit=20" \
  -H "Authorization: Bearer $TOKEN"
```

```json
{ "success": true, "data": [ { "...ticket": "..." } ], "meta": { "page": 1, "limit": 20, "total": 3, "totalPages": 1 } }
```

### `POST /tickets`

| Field         | Type   | Rules                         |
| ------------- | ------ | ----------------------------- |
| `title`       | string | 5–150 characters (trimmed)    |
| `description` | string | 10–5000 characters (trimmed)  |
| `category`    | enum   | required                      |
| `priority`    | enum   | optional, default `medium`    |

Unknown fields (`status`, `createdBy`, …) are rejected with `400`. Returns `201` with the ticket
(`status: "open"`, a new `ticketNumber`). **Event:** `ticket.created`.

### `GET /tickets/stats`

Admins get system-wide numbers. Users get numbers for their own tickets.

```json
{
  "success": true,
  "data": {
    "total": 7,
    "byStatus": { "open": 2, "in_progress": 2, "resolved": 2, "closed": 1 },
    "byPriority": { "low": 2, "medium": 2, "high": 1, "urgent": 2 },
    "byCategory": { "technical": 2, "billing": 2, "account": 1, "feature_request": 1, "general": 1 },
    "unassigned": 1,
    "avgResolutionHours": 5.4
  }
}
```

### `GET /tickets/:id`

`404 TICKET_NOT_FOUND` when the ticket doesn't exist **or belongs to another user**. `400` for a malformed
id.

### `PATCH /tickets/:id`

Send at least one field:

| Field         | Who            | Notes                                              |
| ------------- | -------------- | -------------------------------------------------- |
| `title`       | owner, admin   | same rules as create                               |
| `description` | owner, admin   |                                                    |
| `category`    | owner, admin   |                                                    |
| `priority`    | owner, admin   |                                                    |
| `assignedTo`  | **admin only** | admin user id, or `null` to unassign               |

- An owner can edit **only while `status` is `open`**. Otherwise the API returns `409 TICKET_LOCKED`.
- A non-admin sending `assignedTo` gets `403`. Assigning to a non-admin gets `400 INVALID_ASSIGNEE`.
- `status` is **not** accepted here (use the status endpoint), so sending it returns `400`.

**Events:** `ticket.updated` (with a `changes` diff) and/or `ticket.assigned`.

### `PATCH /tickets/:id/status` (admin)

```json
{ "status": "resolved" }
```

Allowed transitions:

| From          | To                                   |
| ------------- | ------------------------------------ |
| `open`        | `in_progress`, `resolved`, `closed`  |
| `in_progress` | `open`, `resolved`, `closed`         |
| `resolved`    | `open`, `in_progress`, `closed`      |
| `closed`      | `open`                               |

The API sets `resolvedAt` and `closedAt` automatically and clears them on reopen. Errors:
`409 INVALID_STATUS_TRANSITION`, `409 STATUS_UNCHANGED`, `403` for non-admins.
**Events:** `ticket.status_changed`, plus `ticket.resolved` when the new status is `resolved`.

### `DELETE /tickets/:id`

An owner can delete only an `open` ticket (`409 TICKET_LOCKED` otherwise). An admin can delete any ticket.
Returns `204`. The ticket's comments and notifications are deleted, and its activity log is kept.
**Event:** `ticket.deleted`.

---

## Comments

### `GET /tickets/:id/comments`

Chronological thread:

```json
{
  "success": true,
  "data": [
    {
      "id": "6650f2e4a1b2c3d4e5f60730",
      "ticket": "6650f1d3a1b2c3d4e5f60720",
      "author": { "id": "6650f0c2a1b2c3d4e5f60719", "name": "Sarah Support", "role": "admin" },
      "body": "We have whitelisted your domain — please try again.",
      "createdAt": "2026-11-26T09:10:00.000Z",
      "updatedAt": "2026-11-26T09:10:00.000Z"
    }
  ]
}
```

### `POST /tickets/:id/comments`

```json
{ "body": "It works now, thank you!" }
```

`body` must be 1–2000 characters. The ticket owner and any admin can comment. Closed tickets return
`409 TICKET_CLOSED` until they're reopened. Returns `201`. **Event:** `comment.added`.

---

## Activity log

### `GET /tickets/:id/activity` (owner or admin)

Newest first:

```json
{
  "success": true,
  "data": [
    {
      "id": "6650f3f5a1b2c3d4e5f60740",
      "ticket": "6650f1d3a1b2c3d4e5f60720",
      "ticketNumber": "TKT-1001",
      "actor": { "id": "6650f0c2a1b2c3d4e5f60719", "name": "Sarah Support", "role": "admin" },
      "action": "ticket.status_changed",
      "message": "Sarah Support changed the status from In Progress to Resolved",
      "metadata": { "from": "in_progress", "to": "resolved" },
      "createdAt": "2026-11-26T09:20:00.000Z"
    }
  ]
}
```

### `GET /activity` (admin)

System-wide feed. Query: `page` (default 1), `limit` (1–100, default 20). Paginated `meta`.

---

## Notifications

Notifications are created by the event handlers (see the README for the routing rules).

### `GET /notifications`

Query: `page`, `limit` (default 10), `unread=true` to return unread only. `meta` also includes
`unreadCount`.

```json
{
  "success": true,
  "data": [
    {
      "id": "6650f406a1b2c3d4e5f60750",
      "ticket": "6650f1d3a1b2c3d4e5f60720",
      "ticketNumber": "TKT-1001",
      "type": "ticket.resolved",
      "message": "Your ticket TKT-1001 has been resolved. Reply in the comments if the issue persists.",
      "read": false,
      "readAt": null,
      "createdAt": "2026-11-26T09:20:00.000Z"
    }
  ],
  "meta": { "page": 1, "limit": 10, "total": 4, "totalPages": 1, "unreadCount": 3 }
}
```

`ticket` is `null` when the notification is about a ticket that has been deleted.

### `PATCH /notifications/:id/read`

Returns the updated notification. `404` if it doesn't belong to you.

### `PATCH /notifications/read-all`

Returns `{ "data": { "updated": 3 } }`.

---

## Users (admin)

### `GET /users`

Query: `role` (`user` or `admin`), `q` (searches name and email), `page`, `limit`. The frontend uses
`?role=admin` to fill the assignee dropdown. Passwords are never included.
