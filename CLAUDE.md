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

## Safety
- Firebase config points to the production project: any write from a session hits live data.
- `scripts/cleanup-daily-logs.ts` deletes Firestore data (`DO_DELETE = true`). Never run it without explicit user approval.
