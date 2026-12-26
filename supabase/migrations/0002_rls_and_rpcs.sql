-- DimaagLagaa RLS, Permissions & Atomic RPCs

-- ============================================================================
-- Strict Schema & RLS Lockout (Only service_role / trusted Edge Functions)
-- ============================================================================
revoke all on schema app from public, anon, authenticated;
grant usage on schema app to service_role;
grant all on all tables in schema app to service_role;
grant all on all sequences in schema app to service_role;
alter default privileges in schema app grant all on tables to service_role;
alter default privileges in schema app grant all on sequences to service_role;

alter table app.users enable row level security;
alter table app.question_sets enable row level security;
alter table app.questions enable row level security;
alter table app.question_secrets enable row level security;
alter table app.rooms enable row level security;
alter table app.room_players enable row level security;
alter table app.matches enable row level security;
alter table app.match_participants enable row level security;
alter table app.match_rounds enable row level security;
alter table app.round_results enable row level security;
alter table app.submissions enable row level security;
alter table app.xp_ledger enable row level security;
alter table app.solo_sessions enable row level security;
alter table app.daily_challenges enable row level security;
alter table app.achievements enable row level security;

-- Deny all direct browser access via PostgREST to app.* tables.
-- All client operations go through Edge Functions using service_role after Firebase ID token verification.

-- ============================================================================
-- Atomic Phase Transition RPC
-- ============================================================================
create or replace function app.advance_phase(
  p_match_id uuid,
  p_expected_phase text,
  p_expected_round int,
  p_next_phase text,
  p_next_round int,
  p_phase_ends_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = app, public
as $$
declare
  v_updated int;
begin
  update app.matches
  set
    phase = p_next_phase,
    round_number = p_next_round,
    phase_ends_at = p_phase_ends_at,
    completed_at = case
      when p_next_phase in ('MATCH_COMPLETE', 'ABANDONED') then coalesce(completed_at, now())
      else completed_at
    end
  where id = p_match_id
    and phase = p_expected_phase
    and round_number = p_expected_round;

  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$$;

-- ============================================================================
-- Atomic Winner XP Award (50 XP, max 3 MATCH_WIN awards per IST day)
-- ============================================================================
create or replace function app.award_match_win_xp(
  p_match_id uuid,
  p_winner_user_id uuid
)
returns int
language plpgsql
security definer
set search_path = app, public
as $$
declare
  v_today_ist date;
  v_wins_today int;
  v_inserted int;
begin
  v_today_ist := (now() at time zone 'Asia/Kolkata')::date;

  -- Lock user row to prevent concurrent daily-cap race
  perform 1 from app.users where id = p_winner_user_id for update;

  select count(*) into v_wins_today
  from app.xp_ledger
  where user_id = p_winner_user_id
    and source_type = 'MATCH_WIN'
    and (created_at at time zone 'Asia/Kolkata')::date = v_today_ist;

  if v_wins_today >= 3 then
    return 0;
  end if;

  insert into app.xp_ledger (user_id, amount, source_type, source_id)
  values (p_winner_user_id, 50, 'MATCH_WIN', p_match_id::text)
  on conflict (user_id, source_type, source_id) do nothing;

  get diagnostics v_inserted = row_count;
  if v_inserted = 1 then
    update app.users
    set total_xp = total_xp + 50
    where id = p_winner_user_id;
    return 50;
  end if;

  return 0;
end;
$$;

-- ============================================================================
-- Least-Seen Published Question Set Selector
-- ============================================================================
create or replace function app.select_question_set_for_match(p_user_ids uuid[])
returns uuid
language sql
security definer
set search_path = app, public
as $$
  select qs.id
  from app.question_sets qs
  left join app.matches m on m.set_id = qs.id
  left join app.match_participants mp
    on mp.match_id = m.id
   and mp.user_id = any(p_user_ids)
  where qs.status = 'PUBLISHED'
  group by qs.id
  order by count(mp.user_id) asc, random()
  limit 1;
$$;

-- ============================================================================
-- Leaderboard Query (All-time, Week from Monday 00:00 IST, Month from 1st IST)
-- ============================================================================
create or replace function app.get_leaderboard(
  p_period text,
  p_limit int default 50
)
returns table (
  user_id uuid,
  username text,
  avatar text,
  xp bigint,
  wins bigint,
  rank bigint
)
language sql
security definer
set search_path = app, public
as $$
  with bounds as (
    select
      case p_period
        when 'week' then (date_trunc('week', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')
        when 'month' then (date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')
        else '-infinity'::timestamptz
      end as since_ts
  ),
  agg as (
    select
      u.id as user_id,
      u.username,
      u.avatar,
      case
        when p_period = 'all' then u.total_xp::bigint
        else coalesce(sum(l.amount) filter (where l.created_at >= b.since_ts), 0)::bigint
      end as xp,
      count(l.id) filter (where l.source_type = 'MATCH_WIN' and l.created_at >= b.since_ts)::bigint as wins
    from app.users u
    cross join bounds b
    left join app.xp_ledger l on l.user_id = u.id
    group by u.id, u.username, u.avatar, u.total_xp
  )
  select
    a.user_id,
    a.username,
    a.avatar,
    a.xp,
    a.wins,
    row_number() over (order by a.xp desc, a.wins desc, a.user_id asc) as rank
  from agg a
  order by rank asc
  limit greatest(1, least(p_limit, 100));
$$;
