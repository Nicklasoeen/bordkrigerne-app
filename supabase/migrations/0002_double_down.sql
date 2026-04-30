-- ============================================================
-- 0002 — Double Down
--
-- Each team can independently declare "double down" before
-- a match. Their delta is multiplied by 2× (stacks with the
-- cups bonus). The other team's delta is unaffected — it's
-- a personal wager, not a symmetric one.
--
-- Run this in the Supabase SQL editor after 0001_init.sql.
-- ============================================================

alter table public.matches
  add column if not exists team1_double_down boolean not null default false,
  add column if not exists team2_double_down boolean not null default false;

-- The signature changes (two new optional args), so we drop
-- the old function explicitly before recreating. `create or
-- replace` only replaces when signatures match exactly.
drop function if exists public.record_match(uuid[], uuid[], int, int);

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
  v_r1         numeric;
  v_r2         numeric;
  v_t1_won     boolean;
  v_base       numeric;
  v_cups_mult  numeric;
  v_t1_mult    numeric;
  v_t2_mult    numeric;
  v_t1_delta   int;
  v_t2_delta   int;
  v_changes    jsonb := '{}'::jsonb;
  v_match      public.matches;
  pid          uuid;
begin
  if array_length(p_team1, 1) is null or array_length(p_team2, 1) is null then
    raise exception 'each team needs at least one player';
  end if;
  if p_winner not in (1, 2) then
    raise exception 'winner must be 1 or 2';
  end if;

  select coalesce(avg(rating), 1000) into v_r1
    from public.players where id = any (p_team1);
  select coalesce(avg(rating), 1000) into v_r2
    from public.players where id = any (p_team2);

  v_t1_won := p_winner = 1;

  -- Signed Elo base (positive when team 1 wins, negative when they lose).
  v_base := 24 * (
    (case when v_t1_won then 1 else 0 end)
    - 1.0 / (1 + power(10, (v_r2 - v_r1) / 400))
  );

  v_cups_mult := case when p_cups_remaining is null
                      then 1
                      else 1 + p_cups_remaining::numeric / 20
                 end;

  v_t1_mult := v_cups_mult * (case when p_team1_double_down then 2 else 1 end);
  v_t2_mult := v_cups_mult * (case when p_team2_double_down then 2 else 1 end);

  -- Each team's delta is its own multiplier × signed base.
  -- Team 2 gets the negation of team 1's signed base (zero-sum baseline),
  -- with its own personal multiplier on top.
  v_t1_delta := round(v_base * v_t1_mult);
  v_t2_delta := round(-v_base * v_t2_mult);

  foreach pid in array p_team1 loop
    update public.players
       set rating = rating + v_t1_delta,
           wins   = wins   + (case when v_t1_won then 1 else 0 end),
           losses = losses + (case when v_t1_won then 0 else 1 end),
           peak   = greatest(peak, rating + v_t1_delta)
     where id = pid;
    v_changes := v_changes || jsonb_build_object(pid::text, v_t1_delta);
  end loop;

  foreach pid in array p_team2 loop
    update public.players
       set rating = rating + v_t2_delta,
           wins   = wins   + (case when v_t1_won then 0 else 1 end),
           losses = losses + (case when v_t1_won then 1 else 0 end),
           peak   = greatest(peak, rating + v_t2_delta)
     where id = pid;
    v_changes := v_changes || jsonb_build_object(pid::text, v_t2_delta);
  end loop;

  insert into public.matches (
    mode, team1, team2, winner, cups_remaining, changes,
    team1_double_down, team2_double_down
  )
  values (
    case when array_length(p_team1, 1) = 1 then '1v1' else '2v2' end,
    p_team1, p_team2, p_winner, p_cups_remaining, v_changes,
    p_team1_double_down, p_team2_double_down
  )
  returning * into v_match;

  return v_match;
end;
$$;
