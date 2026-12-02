-- Admin API. Every function checks the admin passphrase server-side (bcrypt hash in admin_config).
-- Set or change the passphrase from the Supabase SQL editor (not callable from the browser):
--   select public.admin_set_passphrase('a long passphrase only you know');

create or replace function public.admin_set_passphrase(p_new text) returns text
language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_new is null or length(p_new) < 12 then raise exception 'Passphrase must be at least 12 characters'; end if;
  insert into admin_config (id, passphrase_hash) values (true, extensions.crypt(p_new, extensions.gen_salt('bf', 10)))
  on conflict (id) do update set passphrase_hash = excluded.passphrase_hash, updated_at = now();
  delete from admin_auth_failures;
  return 'Admin passphrase set.';
end $$;

-- Returns true for a correct passphrase. Failed attempts are logged; after 20 failures in
-- 15 minutes all admin logins are refused until the window passes.
create or replace function public._admin_ok(p_key text) returns boolean
language plpgsql volatile security definer set search_path = public, extensions as $$
declare v_hash text;
begin
  if (select count(*) from admin_auth_failures where created_at > now() - interval '15 minutes') >= 20 then
    return false;
  end if;
  select passphrase_hash into v_hash from admin_config where id;
  if v_hash is not null and p_key is not null and length(p_key) >= 12 and extensions.crypt(p_key, v_hash) = v_hash then
    return true;
  end if;
  insert into admin_auth_failures default values;
  delete from admin_auth_failures where created_at < now() - interval '1 day';
  return false;
end $$;

create or replace function public._admin_denied() returns jsonb language sql immutable as $$
  select jsonb_build_object('error', 'UNAUTHORIZED', 'message', 'Admin passphrase rejected.')
$$;

create or replace function public.admin_check(p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public._admin_ok(p_key) then return public._admin_denied(); end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_questions(p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public._admin_ok(p_key) then return public._admin_denied(); end if;
  return jsonb_build_object('questions', coalesce((
    select jsonb_agg(to_jsonb(q) || jsonb_build_object(
        'times_scheduled', (select count(*) from daily_puzzle_questions d where d.question_id = q.id),
        'times_answered', (select count(*) from player_answers a where a.question_id = q.id),
        'avg_points', (select round(avg(points_awarded)) from player_answers a where a.question_id = q.id))
      order by q.id)
    from questions q), '[]'::jsonb));
end $$;

create or replace function public._admin_write_question(p_q jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint := nullif(p_q->>'id', '')::bigint;
begin
  if v_id is null then
    insert into questions (question_text, category, difficulty, correct_value, accepted_uncertainty, timeline_min,
      timeline_max, timeline_step, timeline_format, scoring_threshold, answer_display, explanation, source_url,
      verification_status, active)
    values (p_q->>'question_text', p_q->>'category', (p_q->>'difficulty')::smallint, (p_q->>'correct_value')::numeric,
      coalesce((p_q->>'accepted_uncertainty')::numeric, 0), (p_q->>'timeline_min')::numeric, (p_q->>'timeline_max')::numeric,
      (p_q->>'timeline_step')::numeric, p_q->>'timeline_format', (p_q->>'scoring_threshold')::numeric,
      p_q->>'answer_display', p_q->>'explanation', p_q->>'source_url',
      coalesce(p_q->>'verification_status', 'pending'), coalesce((p_q->>'active')::boolean, true))
    returning id into v_id;
  else
    update questions set
      question_text = p_q->>'question_text', category = p_q->>'category', difficulty = (p_q->>'difficulty')::smallint,
      correct_value = (p_q->>'correct_value')::numeric, accepted_uncertainty = coalesce((p_q->>'accepted_uncertainty')::numeric, 0),
      timeline_min = (p_q->>'timeline_min')::numeric, timeline_max = (p_q->>'timeline_max')::numeric,
      timeline_step = (p_q->>'timeline_step')::numeric, timeline_format = p_q->>'timeline_format',
      scoring_threshold = (p_q->>'scoring_threshold')::numeric, answer_display = p_q->>'answer_display',
      explanation = p_q->>'explanation', source_url = p_q->>'source_url',
      verification_status = coalesce(p_q->>'verification_status', verification_status),
      active = coalesce((p_q->>'active')::boolean, active)
    where id = v_id;
    if not found then raise exception 'Question % not found', v_id; end if;
  end if;
  return v_id;
end $$;

create or replace function public.admin_save_question(p_key text, p_question jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if not public._admin_ok(p_key) then return public._admin_denied(); end if;
  begin
    v_id := public._admin_write_question(p_question);
  exception when others then
    return jsonb_build_object('error', 'INVALID', 'message', sqlerrm);
  end;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Deletes a question that has never been scheduled; otherwise deactivates it so history stays intact.
create or replace function public.admin_delete_question(p_key text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public._admin_ok(p_key) then return public._admin_denied(); end if;
  if exists (select 1 from daily_puzzle_questions where question_id = p_id) then
    update questions set active = false where id = p_id;
    return jsonb_build_object('ok', true, 'result', 'deactivated');
  end if;
  delete from questions where id = p_id;
  return jsonb_build_object('ok', true, 'result', 'deleted');
end $$;

create or replace function public.admin_import_questions(p_key text, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; v_ok int := 0; v_errors jsonb := '[]'::jsonb; v_i int := 0;
begin
  if not public._admin_ok(p_key) then return public._admin_denied(); end if;
  if jsonb_typeof(p_rows) <> 'array' then return jsonb_build_object('error', 'INVALID', 'message', 'Expected an array'); end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    v_i := v_i + 1;
    begin
      perform public._admin_write_question(r - 'id');
      v_ok := v_ok + 1;
    exception when others then
      v_errors := v_errors || jsonb_build_object('row', v_i, 'message', sqlerrm);
    end;
  end loop;
  return jsonb_build_object('ok', true, 'imported', v_ok, 'errors', v_errors);
end $$;

create or replace function public.admin_schedule(p_key text, p_days integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_created int;
begin
  if not public._admin_ok(p_key) then return public._admin_denied(); end if;
  begin
    v_created := public.ensure_puzzles(p_days);
  exception when others then
    return jsonb_build_object('error', 'SCHEDULE_FAILED', 'message', sqlerrm);
  end;
  return jsonb_build_object('ok', true, 'created', v_created);
end $$;

create or replace function public.admin_puzzles(p_key text, p_from date, p_limit integer) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public._admin_ok(p_key) then return public._admin_denied(); end if;
  return jsonb_build_object('puzzles', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'puzzle_number', p.puzzle_number, 'puzzle_date', p.puzzle_date, 'status', p.publication_status,
      'players', (select count(*) from player_sessions s where s.puzzle_id = p.id),
      'questions', (select jsonb_agg(jsonb_build_object('order', d.question_order, 'id', q.id, 'text', q.question_text,
          'category', q.category, 'difficulty', q.difficulty, 'answer', q.answer_display) order by d.question_order)
        from daily_puzzle_questions d join questions q on q.id = d.question_id where d.puzzle_id = p.id))
      order by p.puzzle_date)
    from (select * from daily_puzzles where puzzle_date >= coalesce(p_from, public._today_et())
          order by puzzle_date limit least(greatest(coalesce(p_limit, 30), 1), 400)) p), '[]'::jsonb));
end $$;

-- Manually set the six questions for a date. Refused once anyone has started that puzzle.
create or replace function public.admin_set_puzzle(p_key text, p_date date, p_question_ids bigint[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if not public._admin_ok(p_key) then return public._admin_denied(); end if;
  if array_length(p_question_ids, 1) is distinct from 6
     or (select count(distinct x) from unnest(p_question_ids) x) <> 6 then
    return jsonb_build_object('error', 'INVALID', 'message', 'Pick exactly six different questions.');
  end if;
  if (select count(*) from questions where id = any(p_question_ids) and active and verification_status = 'verified') <> 6 then
    return jsonb_build_object('error', 'INVALID', 'message', 'All six questions must be active and verified.');
  end if;
  if public._puzzle_number(p_date) < 1 then
    return jsonb_build_object('error', 'INVALID', 'message', 'Date is before puzzle #1.');
  end if;
  perform pg_advisory_xact_lock(hashtext('plankillion:schedule'));
  select id into v_id from daily_puzzles where puzzle_date = p_date;
  if v_id is not null and exists (select 1 from player_sessions where puzzle_id = v_id) then
    return jsonb_build_object('error', 'LOCKED', 'message', 'Players have already started this puzzle.');
  end if;
  if v_id is null then
    insert into daily_puzzles (puzzle_number, puzzle_date) values (public._puzzle_number(p_date), p_date) returning id into v_id;
  else
    delete from daily_puzzle_questions where puzzle_id = v_id;
  end if;
  insert into daily_puzzle_questions (puzzle_id, question_id, question_order)
  select v_id, x, o from unnest(p_question_ids) with ordinality as t(x, o);
  return jsonb_build_object('ok', true, 'puzzle_id', v_id);
end $$;

create or replace function public._content_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_today date := public._today_et(); v_last date; v_unused int; v_verified int;
begin
  select max(puzzle_date) into v_last from daily_puzzles;
  select count(*) into v_verified from questions where active and verification_status = 'verified';
  select count(*) into v_unused from questions q where active and verification_status = 'verified'
    and not exists (select 1 from daily_puzzle_questions d where d.question_id = q.id);
  return jsonb_build_object(
    'today', v_today, 'todayPuzzleNumber', public._puzzle_number(v_today),
    'lastScheduledDate', v_last,
    'daysScheduledAhead', greatest(0, coalesce(v_last - v_today + 1, 0)),
    'verifiedQuestions', v_verified, 'unusedVerifiedQuestions', v_unused,
    'daysOfUnusedContent', v_unused / 6,
    'totalDaysOfFreshContent', greatest(0, coalesce(v_last - v_today + 1, 0)) + v_unused / 6,
    'low', (greatest(0, coalesce(v_last - v_today + 1, 0)) + v_unused / 6) < 21);
end $$;

create or replace function public.admin_content_status(p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public._admin_ok(p_key) then return public._admin_denied(); end if;
  return public._content_status();
end $$;

create or replace function public.admin_analytics(p_key text, p_days integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_from date := public._today_et() - (least(greatest(coalesce(p_days, 14), 1), 365) - 1);
begin
  if not public._admin_ok(p_key) then return public._admin_denied(); end if;
  return jsonb_build_object(
    'daily', coalesce((
      select jsonb_agg(row_to_json(x) order by x.date desc) from (
        select p.puzzle_date as date, p.puzzle_number,
          count(s.id) as players,
          count(s.id) filter (where s.completion_status = 'completed') as completed,
          round(100.0 * count(s.id) filter (where s.completion_status = 'completed') / nullif(count(s.id), 0)) as completion_rate,
          round(100.0 * count(s.id) filter (where s.survived) / nullif(count(s.id) filter (where s.completion_status = 'completed'), 0)) as survival_rate,
          round(avg(s.total_score) filter (where s.completion_status = 'completed')) as avg_score
        from daily_puzzles p left join player_sessions s on s.puzzle_id = p.id
        where p.puzzle_date between v_from and public._today_et()
        group by p.puzzle_date, p.puzzle_number) x), '[]'::jsonb),
    'totals', (select jsonb_build_object(
        'players', count(distinct anonymous_player_id),
        'returningPlayers', (select count(*) from (select anonymous_player_id from player_sessions
                              group by anonymous_player_id having count(*) >= 2) r),
        'sessions', count(*),
        'completed', count(*) filter (where completion_status = 'completed'))
      from player_sessions),
    'hardestQuestions', coalesce((
      select jsonb_agg(row_to_json(h)) from (
        select q.id, q.question_text, q.category, count(a.id) as answers, round(avg(a.points_awarded)) as avg_points,
               round(avg(a.error), 2) as avg_error
        from player_answers a join questions q on q.id = a.question_id
        group by q.id having count(a.id) >= 1 order by avg(a.points_awarded) asc limit 15) h), '[]'::jsonb),
    'questionAccuracy', coalesce((
      select jsonb_agg(row_to_json(h)) from (
        select q.id, q.question_text, count(a.id) as answers, round(avg(a.points_awarded) / 10.0, 1) as avg_accuracy_pct
        from player_answers a join questions q on q.id = a.question_id
        group by q.id order by q.id) h), '[]'::jsonb));
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.play_today(text) to anon, authenticated;
grant execute on function public.submit_guess(text, integer, integer, numeric) to anon, authenticated;
grant execute on function public.player_stats(text) to anon, authenticated;
grant execute on function public.admin_check(text) to anon, authenticated;
grant execute on function public.admin_questions(text) to anon, authenticated;
grant execute on function public.admin_save_question(text, jsonb) to anon, authenticated;
grant execute on function public.admin_delete_question(text, bigint) to anon, authenticated;
grant execute on function public.admin_import_questions(text, jsonb) to anon, authenticated;
grant execute on function public.admin_schedule(text, integer) to anon, authenticated;
grant execute on function public.admin_puzzles(text, date, integer) to anon, authenticated;
grant execute on function public.admin_set_puzzle(text, date, bigint[]) to anon, authenticated;
grant execute on function public.admin_content_status(text) to anon, authenticated;
grant execute on function public.admin_analytics(text, integer) to anon, authenticated;
