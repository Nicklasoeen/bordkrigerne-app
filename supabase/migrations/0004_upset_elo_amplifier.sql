-- ============================================================
-- 0004 — Upset Elo amplifier
--
-- When the *winning* team had lower average rating than the
-- loser (underdog upset), amplify the signed Elo base before
-- cups / double-down / per-player streak multipliers apply.
--
--   rating_gap = avg(loser) − avg(winner)  (always ≥ 0 on upsets)
--   upset_mult = 1 + least(gap / 125 * 0.45, 1.05)
--
-- Example: ~100 pt underdog → ~+36% swing; ~280+ pt → capped +105%.
-- Favorites beating underdogs unchanged (rating_gap ≤ 0).
--
-- Run after 0003_win_loss_streak.sql
-- ============================================================

drop function if exists public.record_match(uuid[], uuid[], int, int, boolean, boolean);

create or replace function public.record_match(
  p_team1 uuid[],
  p_team2 uuid[],
  p_winner int,
  p_cups_remaining int default null,
  p_team1_double_down boolean default false,
  p_team2_double_down boolean default false
) returns public.matches
language plpgsql
security invoker
as $$
declare
  v_r1          numeric;
  v_r2          numeric;
  v_t1_won      boolean;
  v_base        numeric;
  v_rating_gap  numeric;
  v_cups_mult   numeric;
  v_t1_mult     numeric;
  v_t2_mult     numeric;
  v_t1_delta    int;
  v_t2_delta    int;
  v_changes     jsonb := '{}'::jsonb;
  v_snapshots   jsonb;
  v_match       public.matches;
  pid           uuid;
  v_ws          int;
  v_ls          int;
  v_pm          numeric;
  v_pd          int;
  v_step        constant numeric := 0.05;
  v_cap         constant numeric := 0.35;
begin
  if array_length(p_team1, 1) is null or array_length(p_team2, 1) is null then
    raise exception 'each team needs at least one player';
  end if;
  if p_winner not in (1, 2) then
    raise exception 'winner must be 1 or 2';
  end if;

  select coalesce(
    jsonb_object_agg(
      sub.id::text,
      jsonb_build_object('w', sub.win_streak, 'l', sub.loss_streak)
    ),
    '{}'::jsonb
  )
  into v_snapshots
  from (
    select distinct u.pid as id
    from unnest(p_team1 || p_team2) as u(pid)
  ) d
  join public.players sub on sub.id = d.id;

  select coalesce(avg(rating), 1000) into v_r1
    from public.players where id = any (p_team1);
  select coalesce(avg(rating), 1000) into v_r2
    from public.players where id = any (p_team2);

  v_t1_won := p_winner = 1;

  v_base := 24 * (
    (case when v_t1_won then 1 else 0 end)
    - 1.0 / (1 + power(10, (v_r2 - v_r1) / 400))
  );

  -- Underdog upset: winner’s team avg was lower than loser’s.
  v_rating_gap := case when v_t1_won then v_r2 - v_r1 else v_r1 - v_r2 end;
  if v_rating_gap > 0 then
    v_base := v_base * (1 + least(v_rating_gap / 125.0 * 0.45, 1.05));
  end if;

  v_cups_mult := case when p_cups_remaining is null
                      then 1
                      else 1 + p_cups_remaining::numeric / 20
                 end;

  v_t1_mult := v_cups_mult * (case when p_team1_double_down then 2 else 1 end);
  v_t2_mult := v_cups_mult * (case when p_team2_double_down then 2 else 1 end);

  v_t1_delta := round(v_base * v_t1_mult);
  v_t2_delta := round(-v_base * v_t2_mult);

  foreach pid in array p_team1 loop
    v_ws := coalesce((v_snapshots -> pid::text ->> 'w')::int, 0);
    v_ls := coalesce((v_snapshots -> pid::text ->> 'l')::int, 0);

    if v_t1_won then
      v_pm := 1 + least(v_step * v_ws, v_cap);
    else
      v_pm := 1 + least(v_step * v_ls, v_cap);
    end if;

    v_pd := round(v_t1_delta * v_pm);

    update public.players
       set rating     = rating + v_pd,
           wins       = wins   + (case when v_t1_won then 1 else 0 end),
           losses     = losses + (case when v_t1_won then 0 else 1 end),
           peak       = greatest(peak, rating + v_pd),
           win_streak = case when v_t1_won then v_ws + 1 else 0 end,
           loss_streak = case when v_t1_won then 0 else v_ls + 1 end
     where id = pid;

    v_changes := v_changes || jsonb_build_object(pid::text, v_pd);
  end loop;

  foreach pid in array p_team2 loop
    v_ws := coalesce((v_snapshots -> pid::text ->> 'w')::int, 0);
    v_ls := coalesce((v_snapshots -> pid::text ->> 'l')::int, 0);

    if not v_t1_won then
      v_pm := 1 + least(v_step * v_ws, v_cap);
    else
      v_pm := 1 + least(v_step * v_ls, v_cap);
    end if;

    v_pd := round(v_t2_delta * v_pm);

    update public.players
       set rating     = rating + v_pd,
           wins       = wins   + (case when v_t1_won then 0 else 1 end),
           losses     = losses + (case when v_t1_won then 1 else 0 end),
           peak       = greatest(peak, rating + v_pd),
           win_streak = case when not v_t1_won then v_ws + 1 else 0 end,
           loss_streak = case when not v_t1_won then 0 else v_ls + 1 end
     where id = pid;

    v_changes := v_changes || jsonb_build_object(pid::text, v_pd);
  end loop;

  insert into public.matches (
    mode, team1, team2, winner, cups_remaining, changes,
    team1_double_down, team2_double_down, streak_snapshots
  )
  values (
    case when array_length(p_team1, 1) = 1 then '1v1' else '2v2' end,
    p_team1, p_team2, p_winner, p_cups_remaining, v_changes,
    p_team1_double_down, p_team2_double_down, coalesce(v_snapshots, '{}'::jsonb)
  )
  returning * into v_match;

  return v_match;
end;
$$;
