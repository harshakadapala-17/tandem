# Tandem: slow, intent-first dating for people early in their careers

Built for the eLitmus "Start-up Founder of a Dating App" challenge.
Zero npm dependencies: Node 22.13+ (built-in `node:sqlite`), vanilla JS front-end, installable as a PWA.

## Run locally (30 seconds)
```bash
node server.js          # http://localhost:3000, auto-seeds a fictional demo community on first run
node test.js http://localhost:3000   # 28 end-to-end API checks (server must be running)
```
Data lives in `data/tandem.db` (delete the folder to reset).

## Deploy free
**Render:** push to GitHub > Render > New > Blueprint > select repo (uses `render.yaml`). Free instances sleep and have an
ephemeral disk, so the demo database re-seeds on wake-up. For persistence add a disk or move to Postgres.
**Anywhere with Docker:** `docker build -t tandem . && docker run -p 3000:3000 -v tandem-data:/data tandem`.

## Test logins (password for all: `Demo@1234`)
| Account | Meant for |
|---|---|
| `aarav@demo.tandem` | man, Bengaluru; has notes waiting in his inbox |
| `meera@demo.tandem` | woman, Bengaluru; has notes waiting in her inbox |
You can also create a fresh account (use any email; no verification email is sent in the demo).

**Suggested 3-minute tour:** log in as Aarav > Today (3 introductions, each with "Why you two") > pick an answer, write a note, Send > the
fictional community reciprocates within ~2s and you match > Matches > chat (a phone number is blocked early, on purpose) > Notes
(anonymised on Free) > Get Plus > demo checkout > Notes now reveal people. Founder dashboard: `/admin?key=admin-demo-key`
(set `ADMIN_KEY` in production).

## Honest list of what is real vs stubbed
| Area | Status |
|---|---|
| Accounts (scrypt-hashed passwords, HttpOnly sessions), 18+ gate, consent capture | Real |
| Matching, daily quota, notes, match expiry, kind-close, chat, report/block, link/phone guard | Real |
| Plus entitlements (quota, inbox reveal) | Real |
| Payment | **Demo mode**: grants Plus without charging. Razorpay hook point is `/api/checkout` (create order, verify HMAC signature, then grant) |
| eLitmus ID verification | **Stub**: 7-digit format check. Production would call an eLitmus endpoint |
| Other profiles | **Fictional seeded demo community**, labelled in the UI. They auto-react so reviewers can test every flow |
| Email/SMS (OTP, notifications) | Not built |
| Photo moderation | Not built (photos are only visible to matches; add ML moderation before scale) |

## Third-party and AI disclosure
Code was written with AI assistance (Claude) and reviewed/tested by the author. Fonts: Fraunces and Inter via Google Fonts. No other
third-party code or templates; no npm packages.

## Layout
`server.js` API + matching + static server, `config.js` questions/plans/limits, `seed.js` demo data, `public/` front-end, `test.js` e2e checks,
`SUBMISSION.md` product reasoning and form answers.
