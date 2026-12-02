-- Plankillion game logic. Everything that touches answers or scores runs here, server-side.

-- ---------------------------------------------------------------- helpers (not callable by clients)
create or replace function public._today_et() returns date
language sql stable set search_path = public as $$
  select (now() at time zone 'America/New_York')::date
$$;

-- Puzzle #1 is 2026-12-01 (Eastern). Numbers are derived from dates, so they can never collide.
create or replace function public._puzzle_number(p_date date) returns integer
language sql immutable set search_path = public as $$
  select (p_date - date '2026-12-01') + 1
$$;

-- Next midnight in America/New_York as an absolute timestamp (DST-safe).
create or replace function public._next_reset(p_date date) returns timestamptz
language sql stable set search_path = public as $$
  select ((p_date + 1)::timestamp at time zone 'America/New_York')
$$;

create or replace function public._player_id(p_token text) returns text
language plpgsql immutable set search_path = public, extensions as $$
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{32,128}$' then
    raise exception 'INVALID_PLAYER_TOKEN' using errcode = '22023';
  end if;
  return encode(extensions.digest(p_token, 'sha256'), 'hex');
end $$;

create or replace function public._calc_points(p_error numeric, p_uncertainty numeric, p_threshold numeric)
returns integer language sql immutable set search_path = public as $$
  select least(1000, greatest(0, round(1000 * greatest(0, 1 - greatest(0, p_error - p_uncertainty) / p_threshold))))::integer
$$;

create or replace function public._plank_move(p_points integer) returns smallint
language sql immutable set search_path = public as $$
  select (case when p_points >= 800 then 0 when p_points >= 600 then 1 when p_points >= 400 then 2
               when p_points >= 200 then 3 else 4 end)::smallint
$$;

create or replace function public._slot_match(p_slot integer, p_difficulty smallint, p_category text)
returns boolean language sql immutable set search_path = public as $$
  select case p_slot
    when 1 then p_difficulty = 1
    when 2 then p_difficulty between 2 and 3 and p_category in
      ('World History', 'American History', 'Exploration', 'Famous People', 'Historical Disasters', 'Architecture')
    when 3 then p_difficulty between 2 and 4 and p_category in
      ('Technology', 'Inventions', 'Pop Culture', 'Movies & Entertainment', 'Music', 'Sports History', 'Companies & Brands')
    when 4 then p_difficulty between 2 and 4 and p_category in
      ('Ancient Civilizations', 'Dinosaurs & Prehistoric Life', 'Scientific Discoveries', 'Space Exploration')
    when 5 then p_difficulty >= 4
    else p_difficulty between 2 and 4
  end
$$;

-- ---------------------------------------------------------------- scheduling
-- Creates the puzzle for a date if it does not exist. Idempotent and safe under concurrency:
-- an advisory lock serializes creation and puzzle_date / puzzle_number are unique.
create or replace function public.ensure_puzzle(p_date date) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_id bigint; v_slots int[]; v_chosen bigint[] := '{}'; v_cats text[] := '{}'; v_q record; v_order int;
begin
  select id into v_id from daily_puzzles where puzzle_date = p_date;
  if found then return v_id; end if;
  if public._puzzle_number(p_date) < 1 then return null; end if;

  perform pg_advisory_xact_lock(hashtext('plankillion:schedule'));
  select id into v_id from daily_puzzles where puzzle_date = p_date;
  if found then return v_id; end if;

  -- Q1 easy and Q6 hard; the middle four themes are shuffled so days don't feel formulaic.
  select array[1] || array_agg(s order by random()) || array[5] into v_slots from unnest(array[2, 3, 4, 0]) s;

  for v_order in 1..6 loop
    select q.id, q.category into v_q
    from questions q
    left join lateral (
      select count(*) as uses, max(dp.puzzle_date) as last_used
      from daily_puzzle_questions d join daily_puzzles dp on dp.id = d.puzzle_id
      where d.question_id = q.id
    ) u on true
    where q.active and q.verification_status = 'verified' and not (q.id = any(v_chosen))
    order by (u.uses > 0),                         -- never repeat until the pool is exhausted
             (q.category = any(v_cats)),           -- one question per category per day
             not public._slot_match(v_slots[v_order], q.difficulty, q.category),
             u.last_used nulls first,
             random()
    limit 1;
    if not found then
      raise exception 'NOT_ENOUGH_QUESTIONS' using errcode = 'P0001';
    end if;
    v_chosen := v_chosen || v_q.id;
    v_cats := v_cats || v_q.category;
  end loop;

  -- order the six by difficulty bucket so the day ramps up, keeping the slot shuffle for ties
  insert into daily_puzzles (puzzle_number, puzzle_date, publication_status)
  values (public._puzzle_number(p_date), p_date, 'published') returning id into v_id;

  insert into daily_puzzle_questions (puzzle_id, question_id, question_order)
  select v_id, c.qid, row_number() over (order by case when c.pos = 1 then 0 when c.pos = 6 then 9 else q.difficulty end, c.pos)
  from unnest(v_chosen) with ordinality as c(qid, pos) join questions q on q.id = c.qid;

  return v_id;
end $$;

-- Keeps the next p_days days (starting today, Eastern) scheduled. Returns how many were created.
create or replace function public.ensure_puzzles(p_days integer default 45) returns integer
language plpgsql security definer set search_path = public as $$
declare v_d date; v_created int := 0; v_before int;
begin
  for v_d in select generate_series(public._today_et(), public._today_et() + (least(greatest(p_days, 1), 400) - 1), interval '1 day')::date loop
    select count(*) into v_before from daily_puzzles where puzzle_date = v_d;
    perform public.ensure_puzzle(v_d);
    if v_before = 0 then v_created := v_created + 1; end if;
  end loop;
  return v_created;
end $$;

-- ---------------------------------------------------------------- payload builders
create or replace function public._public_question(p_puzzle_id bigint, p_order int) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'order', d.question_order, 'text', q.question_text, 'category', q.category,
    'min', q.timeline_min, 'max', q.timeline_max, 'step', q.timeline_step, 'format', q.timeline_format)
  from daily_puzzle_questions d join questions q on q.id = d.question_id
  where d.puzzle_id = p_puzzle_id and d.question_order = p_order
$$;

create or replace function public._session_state(p_session_id bigint) returns jsonb
language plpgsql stable set search_path = public as $$
declare s record; v_answers jsonb;
begin
  select ps.*, p.puzzle_number, p.puzzle_date into s
  from player_sessions ps join daily_puzzles p on p.id = ps.puzzle_id where ps.id = p_session_id;

  select coalesce(jsonb_agg(jsonb_build_object(
      'order', a.question_order, 'text', q.question_text, 'category', q.category,
      'min', q.timeline_min, 'max', q.timeline_max, 'step', q.timeline_step, 'format', q.timeline_format,
      'guess', a.guessed_value, 'correct', q.correct_value, 'answerDisplay', q.answer_display,
      'uncertainty', q.accepted_uncertainty, 'error', a.error, 'points', a.points_awarded,
      'movement', a.plank_movement, 'explanation', q.explanation, 'sourceUrl', q.source_url)
      order by a.question_order), '[]'::jsonb)
  into v_answers
  from player_answers a join questions q on q.id = a.question_id where a.session_id = p_session_id;

  return jsonb_build_object(
    'puzzleNumber', s.puzzle_number, 'puzzleDate', s.puzzle_date, 'status', s.completion_status,
    'currentQuestion', s.current_question, 'totalScore', s.total_score, 'plankPosition', s.plank_position,
    'survived', s.survived, 'answers', v_answers,
    'question', case when s.completion_status = 'in_progress' then public._public_question(s.puzzle_id, s.current_question) end,
    'nextResetAt', public._next_reset(s.puzzle_date), 'serverNow', now());
end $$;

-- ---------------------------------------------------------------- statistics
create or replace function public._player_stats(p_pid text) returns jsonb
language plpgsql stable set search_path = public as $$
declare st record; v_today date := public._today_et(); v_dist jsonb; v_cur int; v_cur_surv int;
begin
  select * into st from player_statistics where anonymous_player_id = p_pid;
  select jsonb_build_object(
      'Pirate Legend', count(*) filter (where total_score >= 5400),
      'Captain', count(*) filter (where total_score between 4800 and 5399),
      'First Mate', count(*) filter (where total_score between 3900 and 4799),
      'Deckhand', count(*) filter (where total_score between 3000 and 3899),
      'Landlubber', count(*) filter (where total_score between 1800 and 2999),
      'Shark Bait', count(*) filter (where total_score < 1800))
    into v_dist
  from player_sessions where anonymous_player_id = p_pid and completion_status = 'completed';

  if st is null then
    return jsonb_build_object('gamesPlayed', 0, 'gamesSurvived', 0, 'survivalPct', 0, 'currentStreak', 0,
      'longestStreak', 0, 'currentSurvivalStreak', 0, 'longestSurvivalStreak', 0, 'averageScore', 0,
      'highestScore', 0, 'perfectGuesses', 0, 'distribution', v_dist, 'lastCompletedDate', null);
  end if;

  -- a streak is only "current" if the last completed puzzle was today or yesterday (Eastern)
  v_cur := case when st.last_completed_date >= v_today - 1 then st.current_streak else 0 end;
  v_cur_surv := case when st.last_completed_date >= v_today - 1 then st.current_survival_streak else 0 end;

  return jsonb_build_object(
    'gamesPlayed', st.games_played, 'gamesSurvived', st.games_survived,
    'survivalPct', case when st.games_played > 0 then round(100.0 * st.games_survived / st.games_played) else 0 end,
    'currentStreak', v_cur, 'longestStreak', st.longest_streak,
    'currentSurvivalStreak', v_cur_surv, 'longestSurvivalStreak', st.longest_survival_streak,
    'averageScore', case when st.games_played > 0 then round(st.total_points::numeric / st.games_played) else 0 end,
    'highestScore', st.highest_score, 'perfectGuesses', st.perfect_guesses,
    'distribution', v_dist, 'lastCompletedDate', st.last_completed_date);
end $$;

-- ---------------------------------------------------------------- public API
-- Start or resume today's game. Returns the session state; never includes an unanswered answer.
create or replace function public.play_today(p_token text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_pid text := public._player_id(p_token); v_today date := public._today_et();
        v_puzzle bigint; v_status text; v_count int; v_sid bigint;
begin
  -- archive unfinished attempts from earlier days (they never count toward stats)
  update player_sessions ps set completion_status = 'abandoned'
  from daily_puzzles p
  where p.id = ps.puzzle_id and ps.anonymous_player_id = v_pid
    and ps.completion_status = 'in_progress' and p.puzzle_date < v_today;

  v_puzzle := public.ensure_puzzle(v_today);
  select publication_status into v_status from daily_puzzles where id = v_puzzle;
  select count(*) into v_count from daily_puzzle_questions where puzzle_id = v_puzzle;
  if v_puzzle is null or v_status <> 'published' or v_count <> 6 then
    return jsonb_build_object('error', 'NO_PUZZLE', 'message', 'Today''s puzzle is not ready yet.');
  end if;

  insert into player_sessions (anonymous_player_id, puzzle_id) values (v_pid, v_puzzle)
  on conflict (anonymous_player_id, puzzle_id) do nothing;
  select id into v_sid from player_sessions where anonymous_player_id = v_pid and puzzle_id = v_puzzle;

  return jsonb_build_object('state', public._session_state(v_sid), 'stats', public._player_stats(v_pid));
end $$;

-- Submit a guess. Scoring is done here; the browser never sends a score.
-- Safe to retry: a repeated submission for an answered question returns the stored result.
create or replace function public.submit_guess(p_token text, p_puzzle_number integer, p_question_order integer, p_guess numeric)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_pid text := public._player_id(p_token); v_today date := public._today_et();
  s record; q record; v_guess numeric; v_error numeric; v_points int; v_move smallint;
  v_pos smallint; v_survived boolean; st record; v_perfect int; v_new_streak int; v_new_surv int;
begin
  select ps.*, p.puzzle_date into s
  from player_sessions ps join daily_puzzles p on p.id = ps.puzzle_id
  where ps.anonymous_player_id = v_pid and p.puzzle_number = p_puzzle_number
  for update of ps;
  if not found then
    return jsonb_build_object('error', 'NO_SESSION', 'message', 'No game found for that puzzle.');
  end if;

  -- duplicate submission (double click, network retry): return what was already recorded
  if exists (select 1 from player_answers where session_id = s.id and question_order = p_question_order) then
    return jsonb_build_object('duplicate', true, 'state', public._session_state(s.id), 'stats', public._player_stats(v_pid));
  end if;

  if s.completion_status = 'completed' then
    return jsonb_build_object('state', public._session_state(s.id), 'stats', public._player_stats(v_pid));
  end if;
  if s.completion_status = 'abandoned' or s.puzzle_date <> v_today then
    update player_sessions set completion_status = 'abandoned' where id = s.id and completion_status = 'in_progress';
    return jsonb_build_object('error', 'PUZZLE_EXPIRED', 'message', 'A new day has dawned. Loading today''s puzzle.');
  end if;
  if p_question_order <> s.current_question then
    return jsonb_build_object('error', 'OUT_OF_ORDER', 'state', public._session_state(s.id));
  end if;

  select qq.* into q from daily_puzzle_questions d join questions qq on qq.id = d.question_id
  where d.puzzle_id = s.puzzle_id and d.question_order = p_question_order;
  if not found then
    return jsonb_build_object('error', 'BAD_QUESTION', 'message', 'That question could not be found.');
  end if;

  if p_guess is null or p_guess < q.timeline_min or p_guess > q.timeline_max then
    return jsonb_build_object('error', 'INVALID_GUESS', 'message', 'That guess is off the edge of the map.');
  end if;
  v_guess := case when q.timeline_format = 'year' then round(p_guess) else round(p_guess, 2) end;
  v_error := abs(v_guess - q.correct_value);
  v_points := public._calc_points(v_error, q.accepted_uncertainty, q.scoring_threshold);
  v_move := public._plank_move(v_points);
  v_pos := least(8, s.plank_position + v_move);

  insert into player_answers (session_id, question_id, question_order, guessed_value, error, points_awarded, plank_movement)
  values (s.id, q.id, p_question_order, v_guess, v_error, v_points, v_move);

  update player_sessions set total_score = total_score + v_points, plank_position = v_pos,
    current_question = current_question + 1
  where id = s.id;

  if p_question_order = 6 then
    v_survived := v_pos < 8;
    update player_sessions set completion_status = 'completed', completed_at = now(), survived = v_survived
    where id = s.id;

    select count(*) into v_perfect from player_answers where session_id = s.id and points_awarded = 1000;

    insert into player_statistics (anonymous_player_id) values (v_pid) on conflict do nothing;
    select * into st from player_statistics where anonymous_player_id = v_pid for update;

    v_new_streak := case when st.last_completed_date = s.puzzle_date - 1 then st.current_streak + 1 else 1 end;
    v_new_surv := case when not v_survived then 0
                       when st.last_completed_date = s.puzzle_date - 1 then st.current_survival_streak + 1
                       else 1 end;

    update player_statistics set
      games_played = games_played + 1,
      games_survived = games_survived + v_survived::int,
      total_points = total_points + s.total_score + v_points,
      highest_score = greatest(highest_score, s.total_score + v_points),
      current_streak = v_new_streak,
      longest_streak = greatest(longest_streak, v_new_streak),
      current_survival_streak = v_new_surv,
      longest_survival_streak = greatest(longest_survival_streak, v_new_surv),
      perfect_guesses = perfect_guesses + v_perfect,
      last_completed_date = s.puzzle_date
    where anonymous_player_id = v_pid;
  end if;

  return jsonb_build_object('state', public._session_state(s.id), 'stats', public._player_stats(v_pid));
end $$;

create or replace function public.player_stats(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  return public._player_stats(public._player_id(p_token));
end $$;

-- ---------------------------------------------------------------- grants
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.play_today(text) to anon, authenticated;
grant execute on function public.submit_guess(text, integer, integer, numeric) to anon, authenticated;
grant execute on function public.player_stats(text) to anon, authenticated;
