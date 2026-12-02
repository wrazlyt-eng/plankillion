-- Daily scheduler: keeps 45 days of puzzles scheduled ahead. ensure_puzzles is idempotent,
-- and play_today() also creates the day's puzzle on demand as a safety net.
create extension if not exists pg_cron;

select cron.unschedule(jobid) from cron.job where jobname = 'plankillion-schedule-puzzles';
select cron.schedule('plankillion-schedule-puzzles', '17 5 * * *', $$select public.ensure_puzzles(45)$$);
