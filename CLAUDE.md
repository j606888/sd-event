# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Product overview

This is an event registration & check-in platform built for **social-dance organizers** (Bachata /
Salsa / Zouk parties, workshops, and festivals). It replaces the common but painful workflow of
collecting sign-ups in a Google Form and printing an A4 Excel sheet to check people off at the door.

What it does well, and why each piece exists:

- **Tiered pricing** (早鳥 / 一般 / 現場) — dance events almost always sell early-bird, regular, and
  door prices. Tiers are time-based (`eventPriceTiers`, the `endsAt = null` tier is the door/fallback
  price); each ticket can carry a per-tier price. Prices are resolved server-side at registration
  time so the charged amount can't drift from what was shown.
- **Ticket groups, multi-select & mutual exclusion** — Full-Pass vs single-class vs party add-ons,
  with rules like "pick one of these" or "choosing a Full-Pass locks the single-class group."
- **Two-part event creation** — `/events/new` asks for event details, then tickets, then a final review;
  tickets can't be skipped before publishing. Steps live in `lib/create-event.ts`, and the ticket questions
  are the same ones the ticket wizard uses (`planSteps()` in `lib/ticket-plan.ts`). A Workshop first asks
  "just one class, no party?"; yes (`TicketPlan.single`) sells one ticket and skips Full Pass / Day Pass.
- **Deleting events** — only events with zero registration records (hidden and refunded ones count) can be
  deleted, by the creator or team owner, from the "⋯" menu in the event list. There is no archive.
- **Leader / Follower stats** — every attendee has a dance role, which organizers need for balance.
- **Payment tracking** (`pending → reported → confirmed | rejected`) — attendees upload a transfer
  screenshot at `/report-payment/[registrationKey]`; organizers confirm and an email goes out.
- **Two daily tabs on the event page** — 報名狀況 (`registrations`: who signed up, payment status) and
  驗票入場 (`door`, `components/events/door/`: search by name/email/phone, scan, walk-in, check in). The page
  opens on 驗票入場 on the event day (`lib/event-day.ts`) and always for staff. Tapping 入場 only opens
  `CheckInSheet` (scanning a QR code opens the same sheet); nothing is written until 確定入場 (invited guests are the exception: one tap, with undo). Brand colour is reserved for things you can tap — never
  use it as the background of an info number.
- **報名狀況 toolbar** — one row of tabs (`RegistrationViewTabs`: payment status plus 邀請, since guests never pay),
  one filter button (online/offline lives in that drawer) and one 新增 menu (`AddEntryMenu`: walk-in, offline, guest).
  Don't add a second row of filters or another add button here. The numbers above it (`EventNumbersStrip`) are not clickable.
- **Registration list layout** — a table with fixed column widths when the list is wide (`registration-table.ts`, container
  queries, so it also adapts when the detail panel is open) and cards on phones. Text wraps; never truncate it with "…".
- **Five equal tabs, view first** — 票券 and 活動資訊 sit in the same row as the daily tabs. Both open as a read-only view;
  編輯 opens a full-screen `EditScreen` whose only exits are 儲存 and 取消. Nothing is written before 儲存.
- **Tickets save as one unit** — `TicketsView` shows what is on sale; `TicketsEditor` edits a local draft
  (`hooks/use-ticket-drafts.ts`, `lib/ticket-draft.ts`), and 儲存 sends the whole draft to `PUT /api/events/[eventId]/tickets`
  (`lib/ticket-save.ts` validates, `lib/ticket-save-sync.ts` writes in one transaction). A `revision` hash rejects the save
  with 409 if someone else changed the tickets meanwhile; sold tickets can't be deleted, only taken off sale. The only
  exception is the ticket wizard, which applies immediately.
- **QR check-in** — the standout feature at the door. Attendees show a QR voucher; staff scan it at
  `/events/[eventId]/scan` and mark each attendee checked in, replacing the printed paper list.
- **Registration numbers** — every registration has a per-event number (#1, #2…), assigned by a Postgres trigger
  (`set_event_registration_number`, migration 0023), never by app code, and never renumbered. `/events/19/12` opens
  that person and `/events/19/g1` opens guest G1: the route renders the same event page, which reads the number from
  the path (`hooks/use-entry-ref.ts`, `lib/registration-number.ts`) and changes it with the history API so nothing reloads.
- **Offline sign-ups** (`source = "offline"`) — people who signed up with an organizer directly. Only a name is
  required; `receivedBy` (報給誰) reuses names the team typed before. No QR, no email. The 線下 filter also covers walk-ins.
- **Guest list** (`eventGuests`) — invited teachers and guests, separate from registrations: no payment, no QR, own
  numbering (G1…), one tap to check in with undo. Not counted in registration stats.
- **On-site (walk-in / cash) registration** — organizers can register someone who shows up at the
  door, charge cash, and check them in on the spot, from a phone. See the walk-in endpoint
  `app/api/events/[eventId]/registrations/walk-in/route.ts` and `WalkInDrawer`.

Public-facing pages use opaque `publicKey` / `registrationKey` (nanoid) URLs and need no login;
organizer dashboards are team-scoped and JWT-authenticated.

## Commands

```bash
npm run dev          # Start dev server (Next.js with Turbopack)
npm run build        # Production build
npm run lint         # ESLint

npm run db:generate      # Generate migration SQL from schema changes (does not touch any DB)
npm run db:migrate       # Apply migrations to LOCAL DB (reads .env)
npm run db:migrate:local # Apply migrations to LOCAL DB (explicit alias)
npm run db:studio        # Open Drizzle Studio against LOCAL DB
npm run db:studio:local  # Open Drizzle Studio against LOCAL DB (explicit alias)
npm run db:migrate:prod  # ⚠️ Apply migrations to PRODUCTION (reads .env.production)
npm run db:studio:prod   # Open Drizzle Studio against PRODUCTION (reads .env.production)
```

### Database environments — local vs production

Environments are separated by **file**, never by commenting URLs in and out:

- `.env` holds the **local** `DATABASE_URL` only. It must never contain the production URL.
- `.env.production` holds the **production** `DATABASE_URL` only.

`drizzle.config.ts` loads `.env` by default; the `:prod` scripts use `dotenv -e .env.production` to override it. SSL is derived from the connection string (local = off, production URL carries `?sslmode=require`), and every `drizzle-kit` run prints `[drizzle] target = LOCAL | REMOTE / PRODUCTION (host)` so the target is visible before anything is applied.

**Rule: any command NOT ending in `:prod` only ever touches the local DB.** Only the `:prod` scripts read `.env.production`. Typical flow: edit `db/schema.ts` → `db:generate` → `db:migrate:local` to verify → `db:migrate:prod` once confirmed.

### Local database

```bash
docker compose up -d  # Start local Postgres on port 54331
```

Local `DATABASE_URL` (already set in `.env`): `postgresql://postgres:password@localhost:54331/sd_event_development`.

## Architecture

**Next.js 16 App Router** — all routes live under `app/`.

### Route structure

| Path | Purpose |
|------|---------|
| `app/events/` | Authenticated organizer dashboard — list, create, manage events |
| `app/events/[eventId]/` | Event detail + registrations management |
| `app/events/[eventId]/[number]/` | Same page with one registration (`12`) or guest (`g1`) open |
| `app/events/[eventId]/scan/` | QR code check-in scanner |
| `app/e/[publicKey]/` | Public event registration page (no auth required) |
| `app/entry-voucher/[registrationKey]/` | QR voucher shown to attendees |
| `app/report-payment/[registrationKey]/` | Payment upload page for attendees |
| `app/registration-success/[registrationKey]/` | Post-registration confirmation |
| `app/teams/` | Team management |
| `app/forgot-password/`, `app/reset-password/` | Self-service password reset (no auth required) |
| `app/api/` | REST API routes |

### Authentication

Custom JWT auth using `jose` + `bcryptjs`. Session stored in an `httpOnly` cookie (`auth_token`, 7-day TTL). No NextAuth.

- `lib/auth.ts` — token creation/verification, cookie helpers, `getSession()`
- `lib/api-auth.ts` — `requireAuth()` and `requireTeamMember()` guards used in API routes

All API routes that require authentication call `requireAuth()` first, then `requireTeamMember()` to enforce team-scoped access.

**Password reset** — `POST /api/auth/forgot-password` emails a one-time link (`/reset-password#<token>`, valid 60 min, rules in `lib/password-reset-rules.ts`); `POST /api/auth/reset-password` consumes it. Only the SHA-256 hash is stored (`password_reset_tokens`). The token sits in the URL fragment so it never reaches server logs, and `components/analytics/Analytics.tsx` strips fragments before pageviews are sent. The forgot endpoint always answers `{ ok: true }` so it can't be used to probe which emails have accounts. Locally (no `RESEND_API_KEY`) the link is printed to the dev server log.

### Database

Drizzle ORM + PostgreSQL (Neon in production). Schema defined in `db/schema.ts`.

Key relationships:
- **Users ↔ Teams** — many-to-many via `teamMembers` (roles: `owner`, `member`)
- **Teams → Events** — a team owns many events
- **Events → EventRegistrations** — registrations are scoped to events
- **EventRegistrations → EventAttendees** — each registration has one or more attendees (dancers: `Leader`, `Follower`, `Not sure`)
- **Events → EventGuests** — the invited guest list, not tied to registrations
- **Events → EventPurchaseItems** — ticket types/price options; can be `hidden` to preserve history without showing them in new registrations
- **Events → EventLocations / Organizers / BankInfos** — reusable team-level resources linked to events

Both `events` and `eventRegistrations` use opaque `publicKey`/`registrationKey` strings (nanoid) for public-facing URLs instead of numeric IDs.

Payment flow: `pending → reported → confirmed | rejected`. Attendees upload a payment screenshot at `/report-payment/[registrationKey]`, which triggers a Resend email to the organizer. A mistaken rejection is reversed with `POST .../registrations/[registrationId]/undo-reject`: the previous status is not stored, so `lib/undo-reject.ts` infers it (never `confirmed` for online sign-ups), and the registration is unhidden too.

### Client-side data fetching

TanStack Query via `providers/QueryProvider.tsx`. API client functions live in `lib/api/`. The active team context (`useCurrentTeam` hook) is the root state: switching teams invalidates event queries.

### Components

- `components/ui/` — shadcn/ui primitives (added via `npx shadcn add <component>`)
- `components/layout/` — `AppShell`, `Header`, `Sidebar` for the authenticated dashboard
- `components/events/management/` — organizer-facing event editing UI
- `components/events/registration/` — public registration flow (multi-step form) and registration detail views

### File uploads

UploadThing (`lib/uploadthing.ts`, `app/api/uploadthing/`) handles image uploads for event covers, organizer photos, and payment screenshots.

### Email

Resend (`lib/email.ts`) sends two transactional emails: registration confirmation and payment confirmation. Configure `RESEND_API_KEY`, `EMAIL_FROM`, and `SITE_URL` in environment.

## Environment variables

See `.env.example`. Required: `DATABASE_URL`, `JWT_SECRET`, `UPLOADTHING_SECRET`, `RESEND_API_KEY`.
