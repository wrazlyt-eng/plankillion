# Plankillion

**Know your history or feed the sharks.** Six guesses. One plank. No mercy.

A once-a-day historical guessing game. Everyone gets the same six questions, picks a year on a timeline,
and walks further out on the plank the worse they guess. Fall off and you finish the day from the water.

- Live: https://plankillion.netlify.app
- Admin: https://plankillion.netlify.app/admin
- Supabase project: `plpbdhfzqhzgqtomjids` (https://supabase.com/dashboard/project/plpbdhfzqhzgqtomjids)

## How it works

| Piece | Where |
| --- | --- |
| UI (React + TypeScript + Vite, custom CSS, SVG art) | `src/` |
| Game logic, scoring, scheduling, admin API (Postgres functions) | `supabase/migrations/` |
| Question bank (source of truth, 221 questions) | `data/questions.mjs` |
| Generated seed SQL / JSON for import | `supabase/seed.sql`, `data/questions.json` |
| Netlify build, SPA redirect, security headers | `netlify.toml` |
| Tests | `tests/` |

### Security model
- Every table has row-level security **on with no policies**, and `anon`/`authenticated` have no table grants. The browser
  can't read or write any table.
- The browser only calls `play_today`, `submit_guess` and `player_stats` (and the passphrase-checked `admin_*` functions).
  These are `SECURITY DEFINER` functions that never return an answer until a guess for it has been stored.
- Scores are computed in the database. The browser sends only the guessed value.
- Players are anonymous: each browser keeps a random secret in `localStorage`; the server stores only its SHA-256 hash.
  No accounts, emails or IPs are stored.
- Duplicate submissions are safe: `(session_id, question_order)` is unique and repeats return the stored result.
- Only the public publishable key is used in the frontend. No service-role key is in this repo.

### Daily reset
Puzzles are keyed by date in `America/New_York`, so the game resets at midnight Eastern, DST included.
Puzzle #1 was 2026-12-01. A `pg_cron` job (`plankillion-schedule-puzzles`, 05:17 UTC) keeps the next 5 days scheduled, and
`play_today` creates the day's puzzle on demand if it's missing. Scheduling is idempotent (unique date/number plus an
advisory lock). Questions don't repeat until the verified pool is used up; then the least recently used come back.

An unfinished game can be resumed the same day. After midnight it is archived (`abandoned`) and doesn't touch stats.

### Scoring
```
error          = |guess - answer|
effectiveError = max(0, error - accepted_uncertainty)
points         = round(1000 * max(0, 1 - effectiveError / zero_point_threshold))
```
Plank: 800+ stay, 600–799 +1, 400–599 +2, 200–399 +3, under 200 +4. Reaching step 8 means overboard.
Max score is 6,000.

Year questions are stored in astronomical numbering (1 BC = 0) so BC/AD distances are right; the UI never shows year 0.
Deep-time questions store millions of years ago as negative numbers.

## Admin

1. Set the admin passphrase once in the Supabase SQL editor (it's stored as a bcrypt hash; it can't be set from the browser):
   ```sql
   select public.admin_set_passphrase('a long passphrase only you know');
   ```
2. Open `/admin` and sign in. Every admin call re-checks the passphrase on the server. After 20 failed attempts in
   15 minutes, admin logins are refused until the window passes.

The admin page has: content supply and low-supply warning, player analytics, question list/add/edit/delete
(questions already used are deactivated instead of deleted), timeline preview and scoring tester, CSV/JSON bulk import,
scheduling, and manually setting a day's six questions.

### Adding questions
- **One at a time:** Admin → Questions → Add question. New questions start as `pending`; set them to `verified` once you've
  checked the date and source. Only verified, active questions are scheduled.
- **In bulk:** Admin → Import. CSV headers:
  `question_text,category,difficulty,format,answer,min,max,step,threshold,uncertainty,explanation,source_url,verification_status`
  (years use negative numbers for BC, `format` is `year` or `mya`).
- **In code:** add rows to `data/questions.mjs`, run `npm run questions:validate` (checks each Wikipedia source exists and
  mentions the answer), then `npm run questions:sql` and run `supabase/seed.sql` in the SQL editor.

Then click **Schedule now** in the admin (or wait for the nightly job).

## Development
```bash
npm install
cp .env.example .env   # fill in your Supabase URL and publishable key
npm run dev
npm test && npm run typecheck && npm run lint && npm run build
```
Database: apply `supabase/migrations/*.sql` in order, then `supabase/seed.sql`.
Share image and icons: `npx vite-node scripts/make-assets.tsx` (needs TTF copies of the fonts, see the script).

## Updating the live site
Netlify builds from the `main` branch of this repo. Push to `main` and Netlify runs `npm run build` and publishes `dist/`.
The two `VITE_SUPABASE_*` variables are set in Netlify → Site configuration → Environment variables.
