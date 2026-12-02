-- Daily leaderboard, visible only to players who have finished that day's puzzle.
-- Players stay anonymous: each gets a random pirate name they can change.

create table if not exists public.player_profiles (
  anonymous_player_id text primary key,
  display_name        text not null check (length(display_name) between 2 and 24),
  updated_at          timestamptz not null default now()
);
alter table public.player_profiles enable row level security;
revoke all on public.player_profiles from anon, authenticated;

create index if not exists player_sessions_board_idx
  on public.player_sessions (puzzle_id, total_score desc, completed_at)
  where completion_status = 'completed';

-- Deterministic default name from the player id, e.g. "Salty Barnacle Bones".
create or replace function public._default_pirate_name(p_pid text) returns text
language sql immutable set search_path = public as $$
  select (array['Salty','Scurvy','Rusty','Jolly','Mad','Peg-Leg','One-Eyed','Barnacle','Stormy','Sneaky','Lucky','Grumpy',
                'Crusty','Soggy','Dread','Gilded','Briny','Rotten','Swift','Cutlass'])[1 + get_byte(decode(p_pid, 'hex'), 0) % 20]
    || ' ' ||
         (array['Pete','Morgan','Bones','Molly','Jack','Anne','Flint','Kidd','Silver','Bonny','Finn','Ruby','Hook','Nell',
                'Barney','Sal','Gus','Wren','Bart','Ivy'])[1 + get_byte(decode(p_pid, 'hex'), 1) % 20]
    || ' ' ||
         (array['the Bold','of the Deep','Sharkbait','Doubloon','Plankwalker','the Grim','Saltbeard','Seadog','Bilgewater',
                'Longboat','Crowsnest','Rumbelly','Shipwreck','Gunpowder','Anchorfoot','the Lost'])[1 + get_byte(decode(p_pid, 'hex'), 2) % 16]
$$;

create or replace function public._pirate_name(p_pid text) returns text
language sql stable set search_path = public as $$
  select coalesce((select display_name from player_profiles where anonymous_player_id = p_pid), public._default_pirate_name(p_pid))
$$;

create or replace function public.leaderboard(p_token text, p_puzzle_number integer) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_pid text := public._player_id(p_token); v_puzzle bigint; v_done boolean;
begin
  select id into v_puzzle from daily_puzzles where puzzle_number = p_puzzle_number;
  if v_puzzle is null then return jsonb_build_object('error', 'NO_PUZZLE', 'message', 'No such puzzle.'); end if;
  select completion_status = 'completed' into v_done from player_sessions where puzzle_id = v_puzzle and anonymous_player_id = v_pid;
  if not coalesce(v_done, false) then
    return jsonb_build_object('error', 'NOT_FINISHED', 'message', 'Finish the puzzle to see the leaderboard.');
  end if;

  return (
    with ranked as (
      select s.anonymous_player_id as pid, s.total_score, s.survived,
             rank() over (order by s.total_score desc, s.survived desc) as rnk,
             row_number() over (order by s.total_score desc, s.survived desc, s.completed_at) as rn
      from player_sessions s
      where s.puzzle_id = v_puzzle and s.completion_status = 'completed'
    )
    select jsonb_build_object(
      'puzzleNumber', p_puzzle_number,
      'totalPlayers', (select count(*) from ranked),
      'you', (select jsonb_build_object('rank', rnk, 'name', public._pirate_name(pid), 'score', total_score, 'survived', survived)
              from ranked where pid = v_pid),
      'top', coalesce((select jsonb_agg(jsonb_build_object('rank', rnk, 'name', public._pirate_name(pid), 'score', total_score,
                                                          'survived', survived, 'isYou', pid = v_pid) order by rn)
                       from ranked where rn <= 20), '[]'::jsonb))
  );
end $$;

create or replace function public.set_pirate_name(p_token text, p_name text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_pid text := public._player_id(p_token); v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if v_name !~ '^[A-Za-z0-9][A-Za-z0-9 ''._-]{1,23}$' then
    return jsonb_build_object('error', 'INVALID_NAME', 'message', 'Use 2 to 24 letters, numbers or spaces.');
  end if;
  if lower(v_name) ~ '(fuck|shit|cunt|nigg|fag|bitch|whore|slut|rape|nazi|hitler|retard|dick|cock|pussy|penis|vagina|porn|sex)' then
    return jsonb_build_object('error', 'INVALID_NAME', 'message', 'Pick a name fit for the whole crew.');
  end if;
  insert into player_profiles (anonymous_player_id, display_name) values (v_pid, v_name)
  on conflict (anonymous_player_id) do update set display_name = excluded.display_name, updated_at = now();
  return jsonb_build_object('ok', true, 'name', v_name);
end $$;

revoke execute on function public._default_pirate_name(text) from public, anon, authenticated;
revoke execute on function public._pirate_name(text) from public, anon, authenticated;
revoke execute on function public.leaderboard(text, integer) from public;
revoke execute on function public.set_pirate_name(text, text) from public;
grant execute on function public.leaderboard(text, integer) to anon, authenticated;
grant execute on function public.set_pirate_name(text, text) to anon, authenticated;
