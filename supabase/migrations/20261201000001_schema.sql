-- Plankillion schema
-- All tables have row-level security enabled with NO policies for anon/authenticated,
-- so the browser can never read or write them directly. All access goes through the
-- SECURITY DEFINER functions in the next migration, which never expose an answer
-- before the guess for it has been recorded.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- questions
create table public.questions (
  id                   bigint generated always as identity primary key,
  question_text        text not null check (length(question_text) between 10 and 400),
  category             text not null,
  difficulty           smallint not null check (difficulty between 1 and 5),
  -- Year questions use astronomical numbering internally (1 BC = 0, 2 BC = -1) so that
  -- distances across the BC/AD boundary are correct. The UI never shows year zero.
  -- "mya" questions store millions of years ago as a negative number (66 mya = -66) so that
  -- older is always further left on the timeline.
  correct_value        numeric not null,
  accepted_uncertainty numeric not null default 0 check (accepted_uncertainty >= 0),
  timeline_min         numeric not null,
  timeline_max         numeric not null,
  timeline_step        numeric not null check (timeline_step > 0),
  timeline_format      text not null check (timeline_format in ('year', 'mya')),
  scoring_threshold    numeric not null check (scoring_threshold > 0),
  answer_display       text not null,
  explanation          text not null,
  source_url           text not null check (source_url ~ '^https://'),
  verification_status  text not null default 'pending' check (verification_status in ('pending', 'verified', 'rejected')),
  active               boolean not null default true,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint questions_range_ok check (timeline_min < timeline_max),
  constraint questions_answer_in_range check (correct_value between timeline_min and timeline_max),
  constraint questions_text_unique unique (question_text)
);
create index questions_pool_idx on public.questions (active, verification_status, difficulty);

-- ---------------------------------------------------------------- daily puzzles
create table public.daily_puzzles (
  id                 bigint generated always as identity primary key,
  puzzle_number      integer not null unique check (puzzle_number > 0),
  puzzle_date        date not null unique,
  publication_status text not null default 'published' check (publication_status in ('draft', 'published')),
  created_at         timestamptz not null default now()
);

create table public.daily_puzzle_questions (
  id             bigint generated always as identity primary key,
  puzzle_id      bigint not null references public.daily_puzzles(id) on delete cascade,
  question_id    bigint not null references public.questions(id),
  question_order smallint not null check (question_order between 1 and 6),
  unique (puzzle_id, question_order),
  unique (puzzle_id, question_id)
);
create index dpq_question_idx on public.daily_puzzle_questions (question_id);

-- ---------------------------------------------------------------- players
-- anonymous_player_id is the SHA-256 of a random secret held only in the player's browser.
create table public.player_sessions (
  id                  bigint generated always as identity primary key,
  anonymous_player_id text not null,
  puzzle_id           bigint not null references public.daily_puzzles(id),
  started_at          timestamptz not null default now(),
  completed_at        timestamptz,
  current_question    smallint not null default 1 check (current_question between 1 and 7),
  total_score         integer not null default 0,
  plank_position      smallint not null default 0 check (plank_position >= 0),
  survived            boolean,
  completion_status   text not null default 'in_progress' check (completion_status in ('in_progress', 'completed', 'abandoned')),
  unique (anonymous_player_id, puzzle_id)
);
create index player_sessions_puzzle_idx on public.player_sessions (puzzle_id, completion_status);

create table public.player_answers (
  id             bigint generated always as identity primary key,
  session_id     bigint not null references public.player_sessions(id) on delete cascade,
  question_id    bigint not null references public.questions(id),
  question_order smallint not null check (question_order between 1 and 6),
  guessed_value  numeric not null,
  error          numeric not null,
  points_awarded integer not null check (points_awarded between 0 and 1000),
  plank_movement smallint not null check (plank_movement between 0 and 4),
  submitted_at   timestamptz not null default now(),
  unique (session_id, question_order)
);
create index player_answers_question_idx on public.player_answers (question_id);

create table public.player_statistics (
  anonymous_player_id     text primary key,
  games_played            integer not null default 0,
  games_survived          integer not null default 0,
  total_points            bigint not null default 0,
  highest_score           integer not null default 0,
  current_streak          integer not null default 0,
  longest_streak          integer not null default 0,
  current_survival_streak integer not null default 0,
  longest_survival_streak integer not null default 0,
  perfect_guesses         integer not null default 0,
  last_completed_date     date
);

-- ---------------------------------------------------------------- admin
create table public.admin_config (
  id              boolean primary key default true check (id),
  passphrase_hash text not null,
  updated_at      timestamptz not null default now()
);

create table public.admin_auth_failures (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- RLS: deny all direct access
alter table public.questions               enable row level security;
alter table public.daily_puzzles           enable row level security;
alter table public.daily_puzzle_questions  enable row level security;
alter table public.player_sessions         enable row level security;
alter table public.player_answers          enable row level security;
alter table public.player_statistics       enable row level security;
alter table public.admin_config            enable row level security;
alter table public.admin_auth_failures     enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;

create trigger questions_touch before update on public.questions
for each row execute function public.touch_updated_at();
