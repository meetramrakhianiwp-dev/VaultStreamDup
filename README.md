# VaultStream

VaultStream is a multi-user file storage and audit log platform built with TypeScript, Node.js and Express. Files are stored on disk and metadata is kept in JSON files. Every important action is written to an audit log.

## Features

- Role-based access: `ADMIN`, `EDITOR` and `VIEWER`.
- Streamed uploads (raw request body, up to 50MB) with rejection of executable files (MZ and ELF signatures).
- Streamed downloads.
- File list with search, tag and status filters, sorting, and pagination.
- Soft delete: deleted files are hidden but kept on disk.
- Audit log written as NDJSON through an event emitter.
- Admin dashboard (server-rendered) and an audit log API.
- Cleanup script for old archived files.

## Setup

Requirements: Node.js 20 or newer, and npm.

```bash
npm install
cp .env.example .env     # on Windows: copy .env.example .env
```

Edit `.env` and set a real `JWT_SECRET`. Then build and start the server:

```bash
npm run build
npm start                # or: npm run dev, which reloads on changes
```

The server listens on `http://localhost:3000` by default.

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Port to listen on |
| `NODE_ENV` | `development` | `development`, `test` or `production` |
| `JWT_SECRET` | none, required | Signs login tokens |
| `JWT_EXPIRES_IN` | `1h` | Token lifetime |
| `MAX_FILE_SIZE_MB` | `50` | Upload size limit |
| `STORAGE_DIR` | `./storage` | Where files and JSON data are kept |

## Roles

| Action | ADMIN | EDITOR | VIEWER |
|---|---|---|---|
| Register and log in | yes | yes | yes |
| Upload a file | yes | yes | no |
| List, get and download files | yes | yes | yes |
| Update a file (PATCH) | any file | own files | no |
| Delete a file (soft delete) | any file | own files | no |
| Read the audit log API | yes | no | no |
| Open the admin dashboard | yes | no | no |

## API overview

| Method | Path | Who | Notes |
|---|---|---|---|
| POST | `/api/auth/register` | public | Body: `name`, `email`, `password`, `role` |
| POST | `/api/auth/login` | public | Returns a token |
| GET | `/api/auth/me` | any logged-in user | Current profile |
| POST | `/api/files/upload` | ADMIN, EDITOR | Raw body. Headers: `x-file-name` (required), `x-file-tags` (optional, comma-separated) |
| GET | `/api/files` | any logged-in user | Query: `page`, `limit`, `search`, `tag`, `status`, `sortBy`, `order` |
| GET | `/api/files/:id` | any logged-in user | Metadata only |
| GET | `/api/files/:id/download` | any logged-in user | Streams the file |
| PATCH | `/api/files/:id` | ADMIN, EDITOR (own) | JSON body with `originalName`, `status` or `tags` |
| DELETE | `/api/files/:id` | ADMIN, EDITOR (own) | Soft delete |
| GET | `/api/logs` | ADMIN | Query: `action`, `actorId`, `page`, `limit` (max 100) |
| GET | `/admin/login` | public | Login page for the dashboard |
| GET | `/admin/dashboard` | ADMIN | Metrics and the 15 latest audit entries |

Every response has the shape `{ success, message, data, meta }`. Errors use `{ success: false, message, data: null, meta: null, error: { code, details } }`.

## Sample requests

These use `curl` with Bash. On Windows PowerShell, use `curl.exe` and the same options.

Register an admin and log in:

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H "content-type: application/json" \
  -d '{"name":"Admin User","email":"admin@example.com","password":"password123","role":"ADMIN"}'

curl -X POST http://localhost:3000/api/auth/login \
  -H "content-type: application/json" \
  -d '{"email":"admin@example.com","password":"password123"}'
```

Copy the `token` value from the login response into `TOKEN`:

```bash
TOKEN="paste-token-here"
```

Upload a file (the body is the raw file):

```bash
curl -X POST http://localhost:3000/api/files/upload \
  -H "Authorization: Bearer $TOKEN" \
  -H "x-file-name: report.pdf" \
  -H "x-file-tags: finance, q4" \
  -H "content-type: application/pdf" \
  --data-binary @report.pdf
```

List files with filters and pagination:

```bash
curl "http://localhost:3000/api/files?search=report&tag=finance&status=ACTIVE&sortBy=createdAt&order=desc&page=1&limit=10" \
  -H "Authorization: Bearer $TOKEN"
```

Download a file:

```bash
curl -OJ http://localhost:3000/api/files/FILE_ID/download -H "Authorization: Bearer $TOKEN"
```

Update a file:

```bash
curl -X PATCH http://localhost:3000/api/files/FILE_ID \
  -H "Authorization: Bearer $TOKEN" \
  -H "content-type: application/json" \
  -d '{"tags":["finance","archived-2026"],"status":"ARCHIVED"}'
```

Delete a file (soft delete):

```bash
curl -X DELETE http://localhost:3000/api/files/FILE_ID -H "Authorization: Bearer $TOKEN"
```

Read the audit log (ADMIN only):

```bash
curl "http://localhost:3000/api/logs?action=FILE_UPLOAD&page=1&limit=20" -H "Authorization: Bearer $TOKEN"
```

## Admin dashboard

Open `http://localhost:3000/admin/login` in a browser and sign in with an ADMIN account. The dashboard shows the total number of users, active and archived files, total storage used, and the 15 most recent audit entries. It refreshes every 30 seconds.

The login sets an HTTP-only cookie that is valid for the `/admin` pages. A browser can't send the `Authorization` header on page requests, so this is how the dashboard is protected.

## Cleanup script

`scripts/cleanup.cjs` finds files that are `ARCHIVED` and haven't changed for more than 30 days.

```bash
npm run cleanup                  # dry run (default): shows what would happen, changes nothing
npm run cleanup -- --archive     # moves those files into storage/archive/
npm run cleanup -- --delete      # deletes those files and their records
```

Stop the server before running `--archive` or `--delete`, because the server also writes `files.json`. Each change is written to `storage/audit.log` with `"source": "cleanup"`.

## Project layout

```
src/
  app.ts                 Express app and route mounts
  server.ts              HTTP server, graceful shutdown, audit writer startup
  config/                Environment settings
  controllers/           Request handlers
  decorators/            @LogExecution (logs method timing)
  errors/                AppError hierarchy
  events/                AuditEventEmitter
  middleware/            Auth, rate limiting, upload headers, admin session, errors
  repositories/          JSON-backed data access
  routes/                Route definitions
  services/              Business logic and audit log reading
  storage/               JSON store and storage setup
  types/                 Models and enums
  utils/                 Helpers (streams, validation, cookies, formatting)
views/                   EJS templates for the admin pages
public/styles.css        Dashboard stylesheet
scripts/cleanup.cjs      Cleanup script (CommonJS)
```

## Testing

There is no automated test suite yet. Start the server and try the requests above. Check the results in `storage/audit.log` and in the dashboard.
