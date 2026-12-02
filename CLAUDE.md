# Flock Planner (Tarım Gıda ERP)

Project rules are shared with Cursor and live in `.cursorrules`; they apply to every task here:

@.cursorrules

## Stack
- Next.js 16 (App Router, `src/app`), React 19, TypeScript, Tailwind 4
- Firebase client SDK (`lib/firebase.ts`) for Firestore + Auth
- InfluxDB (`lib/influx.ts`) for coop sensor data (`src/app/coop-status/api/*`)
- OpenAI Responses API in `src/app/api/daily-entry/parse/route.ts`

## Commands
- `npm ci` – install
- `npm run dev` – dev server
- `npx tsc --noEmit` – type check (passes)
- `npm run lint` – has pre-existing errors; do not treat them as regressions
- `npm run build` – requires `NEXT_PUBLIC_FIREBASE_*` env vars (`lib/firebase.ts` throws on import without them)

## Data model rules
- `daily_logs`: exactly one document per flock per day. Never create one with `doc(collection(...))`; resolve the ID with `resolveDailyLogIds` / `resolveDailyLogId` from `lib/dailyLogs.ts` at save time (reuses legacy random-ID docs, otherwise `${flockId}_${yyyy-MM-dd}`), and write with `{ merge: true }` only the fields the user changed.

## Safety – the system is in active daily use
Firebase config points to the production project: any write from a session hits live data. Nothing may break running flows.

Data changes (Firestore reads/edits requested in chat):
1. Dry run first: show the affected docs with before/after values; write nothing.
2. Back up the affected docs to JSON before writing.
3. Wait for explicit user approval; flag deletions in **bold**.
4. Apply related changes atomically with `writeBatch`.
5. Read back and verify after writing.

Code changes:
- Work on a branch; never push to `main` directly. Merging is the user's call.
- `npx tsc --noEmit` and `npm run build` must pass before pushing.
- Any change to the Firestore data shape needs user approval first.
- `scripts/cleanup-daily-logs.ts` deletes Firestore data (`DO_DELETE = true`). Never run it without explicit user approval.
