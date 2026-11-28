# Database Design

**Database:** MongoDB, accessed through Mongoose 9. Schemas live in
[`backend/src/models`](../backend/src/models).

## Entity relationship diagram

```mermaid
erDiagram
    USER ||--o{ TICKET : "creates (createdBy)"
    USER |o--o{ TICKET : "is assigned (assignedTo, admins only)"
    TICKET ||--o{ COMMENT : "has"
    USER ||--o{ COMMENT : "writes (author)"
    TICKET ||--o{ ACTIVITY_LOG : "has history"
    USER ||--o{ ACTIVITY_LOG : "performs (actor)"
    USER ||--o{ NOTIFICATION : "receives (recipient)"
    TICKET |o--o{ NOTIFICATION : "is about"

    USER {
        ObjectId _id PK
        string name
        string email UK "lowercase"
        string password "bcrypt hash, select:false"
        enum role "user | admin"
        date createdAt
        date updatedAt
    }
    TICKET {
        ObjectId _id PK
        string ticketNumber UK "TKT-1001"
        string title "5-150"
        string description "10-5000"
        enum category
        enum priority "low | medium | high | urgent"
        number priorityRank "1-4, for sorting"
        enum status "open | in_progress | resolved | closed"
        ObjectId createdBy FK
        ObjectId assignedTo FK "nullable"
        number commentCount "denormalised"
        date resolvedAt "nullable"
        date closedAt "nullable"
        number __v "optimistic concurrency"
        date createdAt
        date updatedAt
    }
    COMMENT {
        ObjectId _id PK
        ObjectId ticket FK
        ObjectId author FK
        string body "1-2000"
        date createdAt
        date updatedAt
    }
    ACTIVITY_LOG {
        ObjectId _id PK
        ObjectId ticket FK "kept after ticket deletion"
        string ticketNumber "snapshot"
        ObjectId actor FK
        enum action "event name"
        string message
        object metadata "changes, from/to, ..."
        date createdAt
    }
    NOTIFICATION {
        ObjectId _id PK
        ObjectId recipient FK
        ObjectId ticket FK "nullable"
        string ticketNumber "snapshot"
        enum type "event name"
        string message
        boolean read
        date readAt "nullable"
        date createdAt
    }
    COUNTER {
        string _id PK "e.g. 'ticket'"
        number seq
    }
```

## Collections

### `users`

| Field       | Type     | Constraints / notes                                                        |
| ----------- | -------- | -------------------------------------------------------------------------- |
| `name`      | String   | required, trimmed, 2–80                                                    |
| `email`     | String   | required, **unique**, lowercased, trimmed                                  |
| `password`  | String   | bcrypt hash, **`select: false`**, removed by `toJSON`                      |
| `role`      | String   | `user` (default) or `admin`, indexed                                       |
| timestamps  | Date     | `createdAt`, `updatedAt`                                                   |

The password is hashed in a `pre('save')` hook, so it can never be stored in plain text, whichever code path
creates the user.

### `tickets`

| Field          | Type     | Constraints / notes                                                     |
| -------------- | -------- | ----------------------------------------------------------------------- |
| `ticketNumber` | String   | **unique**, generated from the `counters` collection                    |
| `title`        | String   | required, 5–150                                                         |
| `description`  | String   | required, 10–5000                                                       |
| `category`     | String   | enum                                                                    |
| `priority`     | String   | enum, default `medium`                                                  |
| `priorityRank` | Number   | derived from `priority` in a `pre('validate')` hook, hidden from the API |
| `status`       | String   | enum, default `open`                                                    |
| `createdBy`    | ObjectId | → `users`, required                                                     |
| `assignedTo`   | ObjectId | → `users` (admin), default `null`                                       |
| `commentCount` | Number   | incremented atomically (`$inc`) when a comment is added                 |
| `resolvedAt`   | Date     | set on `resolved`, cleared on reopen                                    |
| `closedAt`     | Date     | set on `closed`, cleared on reopen                                      |
| `__v`          | Number   | version key used by `optimisticConcurrency: true`                       |

### `comments`

| Field    | Type     | Notes                         |
| -------- | -------- | ----------------------------- |
| `ticket` | ObjectId | → `tickets`, required         |
| `author` | ObjectId | → `users`, required           |
| `body`   | String   | required, 1–2000              |

### `activitylogs` (append-only)

| Field          | Type     | Notes                                                                    |
| -------------- | -------- | ------------------------------------------------------------------------ |
| `ticket`       | ObjectId | → `tickets`. **Kept when the ticket is deleted** (audit trail)           |
| `ticketNumber` | String   | snapshot, so entries stay readable after deletion                        |
| `actor`        | ObjectId | → `users`                                                                |
| `action`       | String   | event name (`ticket.created`, `ticket.status_changed`, …)                |
| `message`      | String   | human-readable sentence, built once when the entry is written            |
| `metadata`     | Mixed    | event details, e.g. `{ changes: { priority: { from, to } } }`            |
| `createdAt`    | Date     | no `updatedAt`, because entries are never modified                       |

### `notifications`

| Field          | Type     | Notes                                                       |
| -------------- | -------- | ----------------------------------------------------------- |
| `recipient`    | ObjectId | → `users`, required                                         |
| `ticket`       | ObjectId | → `tickets`, `null` for "your ticket was deleted"           |
| `ticketNumber` | String   | snapshot                                                    |
| `type`         | String   | event name                                                  |
| `message`      | String   | ≤ 500 characters                                            |
| `read`         | Boolean  | default `false`                                             |
| `readAt`       | Date     | set when marked read                                        |

### `counters`

`{ _id: "ticket", seq: 7 }`. `findOneAndUpdate({ _id: "ticket" }, { $inc: { seq: 1 } }, { upsert: true })` is
atomic, so two tickets created at the same moment can never get the same number.

## Indexes

Each index exists to support a specific query:

| Collection      | Index                                          | Serves                                                         |
| --------------- | ---------------------------------------------- | -------------------------------------------------------------- |
| `users`         | `{ email: 1 }` **unique**                      | login and duplicate-email protection                           |
| `users`         | `{ role: 1 }`                                  | "all admins" (notifications, assignee dropdown)                |
| `tickets`       | `{ ticketNumber: 1 }` **unique**               | lookup by human reference, uniqueness                          |
| `tickets`       | `{ createdBy: 1, createdAt: -1 }`              | "my tickets", newest first (the most common user query)        |
| `tickets`       | `{ status: 1, priorityRank: -1, createdAt: -1 }` | admin queue filtered by status, sorted by urgency            |
| `tickets`       | `{ assignedTo: 1, status: 1 }`                 | "assigned to me" / "unassigned" views                          |
| `comments`      | `{ ticket: 1, createdAt: 1 }`                  | a ticket's thread in chronological order                       |
| `activitylogs`  | `{ ticket: 1, createdAt: -1 }`                 | a ticket's timeline                                            |
| `activitylogs`  | `{ createdAt: -1 }`                            | the admin's global feed                                        |
| `notifications` | `{ recipient: 1, read: 1, createdAt: -1 }`     | "my (unread) notifications" and the unread count               |
| `notifications` | `{ ticket: 1 }`                                | cascade delete when a ticket is removed                        |

`connectDatabase()` calls `Model.init()` for every model on startup, so the indexes, especially the unique
ones, exist before the app serves its first request.

## Design decisions

**Referencing instead of embedding.** Comments, activity entries and notifications are separate collections
that reference the ticket, rather than arrays inside it:

- They grow without bound. Embedding them risks the 16 MB document limit and makes every ticket write
  rewrite a large document.
- They are read independently. The ticket list never needs comments, and the notification bell never needs
  tickets.
- They can be paginated and indexed on their own.

**Selective denormalisation.**

- `commentCount` on the ticket avoids a `$lookup` or `count` per row on list pages.
- `ticketNumber` is copied into activity entries and notifications so they still make sense after the ticket
  is deleted.
- `priorityRank` gives a correct sort order for a string enum.

**Data integrity.**

- Validation runs in two layers: Zod at the API boundary (with friendly messages) and the Mongoose schema
  (types, enums, lengths) as a safety net.
- `optimisticConcurrency` on tickets turns "two admins edit at the same time" into a `409` instead of a silent
  lost update.
- On delete, the ticket goes first, then its comments and notifications. A partial failure can only leave
  invisible orphans, never a ticket with missing data. With a replica set (MongoDB Atlas), these writes could
  run in a multi-document transaction.

**Access patterns drive security too.** Every ticket read goes through one helper that adds
`createdBy: <current user>` to the filter for non-admins. The database itself never returns another user's
ticket, comments or timeline.

## Example documents

```jsonc
// tickets
{
  "_id": ObjectId("6650f1d3a1b2c3d4e5f60720"),
  "ticketNumber": "TKT-1001",
  "title": "Unable to reset my password",
  "description": "I requested a password reset link three times but the email never arrives.",
  "category": "account",
  "priority": "high",
  "priorityRank": 3,
  "status": "resolved",
  "createdBy": ObjectId("6650f0c2a1b2c3d4e5f60718"),
  "assignedTo": ObjectId("6650f0c2a1b2c3d4e5f60719"),
  "commentCount": 2,
  "resolvedAt": ISODate("2026-11-26T09:20:00Z"),
  "closedAt": null,
  "createdAt": ISODate("2026-11-26T09:05:00Z"),
  "updatedAt": ISODate("2026-11-26T09:20:00Z"),
  "__v": 3
}

// activitylogs
{
  "_id": ObjectId("6650f3f5a1b2c3d4e5f60740"),
  "ticket": ObjectId("6650f1d3a1b2c3d4e5f60720"),
  "ticketNumber": "TKT-1001",
  "actor": ObjectId("6650f0c2a1b2c3d4e5f60719"),
  "action": "ticket.status_changed",
  "message": "Sarah Support changed the status from In Progress to Resolved",
  "metadata": { "from": "in_progress", "to": "resolved" },
  "createdAt": ISODate("2026-11-26T09:20:00Z")
}
```
