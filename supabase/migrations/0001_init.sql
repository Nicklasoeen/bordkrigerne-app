-- ============================================================
-- The Beerpong League — initial schema, policies, and RPCs.
-- Paste this whole file into the Supabase SQL editor and run.
-- ============================================================

create extension if not exists pgcrypto;

-- ---------------------------------------
-- Tables
-- ---------------------------------------

create table if not exists public.players (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  rating      int  not null default 1000,
  wins        int  not null default 0,
  losses      int  not null default 0,
  peak        int  not null default 1000,
  created_at  timestamptz not null default now()
);

create table if not exists public.matches (
  id              uuid primary key default gen_random_uuid(),
  played_at       timestamptz not null default now(),
  mode            text not null check (mode in ('1v1', '2v2')),
  team1           uuid[] not null,
  team2           uuid[] not null,
  winner          int  not null check (winner in (1, 2)),
  cups_remaining  int,
  changes         jsonb not null default '{}'::jsonb
);

create index if not exists matches_played_at_idx
  on public.matches (played_at desc);

-- ---------------------------------------
-- Row Level Security
--
-- This is an "open league" model: anyone holding the
-- anon key can read and write. That's fine for a private
-- group of friends sharing the URL. To lock it down later,
-- replace these policies with auth-based ones.
-- ---------------------------------------

alter table public.players enable row level security;
alter table public.matches enable row level security;

drop policy if exists "anon read players"  on public.players;
drop policy if exists "anon write players" on public.players;
drop policy if exists "anon read matches"  on public.matches;
drop policy if exists "anon write matches" on public.matches;

create policy "anon read players"
  on public.players for select to anon, authenticated using (true);

create policy "anon write players"
  on public.players for all to anon, authenticated
  using (true) with check (true);

create policy "anon read matches"
  on public.matches for select to anon, authenticated using (true);

create policy "anon write matches"
  on public.matches for all to anon, authenticated
  using (true) with check (true);

-- ---------------------------------------
-- record_match
--
-- Atomically:
--   1. computes Elo deltas from team averages
--   2. updates each player's rating / wins / losses / peak
--   3. inserts a single matches row with the per-player deltas
--
-- Returns the inserted match row.
-- Constants: K = 24, base rating = 1000.
-- ---------------------------------------

create or replace function public.record_match(
  p_team1 uuid[],
  p_team2 uuid[],
  p_winner int,
  p_cups_remaining int default null
) returns public.matches
language plpgsql
security invoker
as $$
declare
  v_r1        numeric;
  v_r2        numeric;
  v_t1_won    boolean;
  v_base      int;
  v_mult      numeric;
  v_t1_delta  int;
  v_t2_delta  int;
  v_changes   jsonb := '{}'::jsonb;
  v_match     public.matches;
  pid         uuid;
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
  v_base   := round(
    24 * (
      (case when v_t1_won then 1 else 0 end)
      - 1.0 / (1 + power(10, (v_r2 - v_r1) / 400))
    )
  );
  v_mult     := case when p_cups_remaining is null
                     then 1
                     else 1 + p_cups_remaining::numeric / 20
                end;
  v_t1_delta := round(v_base * v_mult);
  v_t2_delta := -v_t1_delta;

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

  insert into public.matches (mode, team1, team2, winner, cups_remaining, changes)
  values (
    case when array_length(p_team1, 1) = 1 then '1v1' else '2v2' end,
    p_team1, p_team2, p_winner, p_cups_remaining, v_changes
  )
  returning * into v_match;

  return v_match;
end;
$$;

-- ---------------------------------------
-- undo_last_match
--
-- Reverts the most recent match's rating + W/L deltas
-- and deletes the match row. Peak is intentionally left
-- alone (a peak set by an undone match remains as a
-- historical high — adjust here if you want different
-- behaviour).
-- ---------------------------------------

create or replace function public.undo_last_match() returns void
language plpgsql
security invoker
as $$
declare
  v_match  public.matches;
  v_t1_won boolean;
  pid      uuid;
  v_delta  int;
begin
  select * into v_match
    from public.matches
    order by played_at desc
    limit 1;

  if not found then
    return;
  end if;

  v_t1_won := v_match.winner = 1;

  foreach pid in array v_match.team1 loop
    v_delta := coalesce((v_match.changes ->> pid::text)::int, 0);
    update public.players
       set rating = rating - v_delta,
           wins   = wins   - (case when v_t1_won then 1 else 0 end),
           losses = losses - (case when v_t1_won then 0 else 1 end)
     where id = pid;
  end loop;

  foreach pid in array v_match.team2 loop
    v_delta := coalesce((v_match.changes ->> pid::text)::int, 0);
    update public.players
       set rating = rating - v_delta,
           wins   = wins   - (case when v_t1_won then 0 else 1 end),
           losses = losses - (case when v_t1_won then 1 else 0 end)
     where id = pid;
  end loop;

  delete from public.matches where id = v_match.id;
end;
$$;

-- ---------------------------------------
-- Realtime
-- ---------------------------------------

alter publication supabase_realtime add table public.players;
alter publication supabase_realtime add table public.matches;
