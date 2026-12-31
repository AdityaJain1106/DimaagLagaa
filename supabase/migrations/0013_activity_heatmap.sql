-- Activity Heatmap & Streaks RPC (Solo, Arena, Championship, Weekly Boss)

create or replace function app.get_user_activity_heatmap(
  p_user_id uuid,
  p_days int default 182
)
returns jsonb
language plpgsql
security definer
set search_path = app, public
as $$
declare
  v_days int := greatest(7, least(coalesce(p_days, 182), 365));
  v_today date := (now() at time zone 'UTC')::date;
  v_start date := v_today - (v_days - 1);
  v_result jsonb;
begin
  with calendar as (
    select generate_series(v_start, v_today, interval '1 day')::date as day
  ),
  solo_counts as (
    select
      (completed_at at time zone 'UTC')::date as day,
      count(*)::int as cnt
    from app.solo_sessions
    where user_id = p_user_id
      and completed_at is not null
      and (completed_at at time zone 'UTC')::date between v_start and v_today
    group by 1
  ),
  match_counts as (
    select
      (m.completed_at at time zone 'UTC')::date as day,
      count(*) filter (where coalesce(m.format, 'STANDARD') <> 'CHAMPIONSHIP')::int as arena_cnt,
      count(*) filter (where m.format = 'CHAMPIONSHIP')::int as champ_cnt
    from app.match_participants mp
    join app.matches m on m.id = mp.match_id
    where mp.user_id = p_user_id
      and mp.left_at is null
      and m.phase = 'MATCH_COMPLETE'
      and m.completed_at is not null
      and (m.completed_at at time zone 'UTC')::date between v_start and v_today
    group by 1
  ),
  boss_counts as (
    select
      (solved_at at time zone 'UTC')::date as day,
      count(*)::int as cnt
    from app.weekly_solves
    where user_id = p_user_id
      and (solved_at at time zone 'UTC')::date between v_start and v_today
    group by 1
  ),
  daily as (
    select
      c.day,
      coalesce(s.cnt, 0) as solo,
      coalesce(m.arena_cnt, 0) as arena,
      coalesce(m.champ_cnt, 0) as championship,
      coalesce(b.cnt, 0) as boss,
      (coalesce(s.cnt, 0) + coalesce(m.arena_cnt, 0) + coalesce(m.champ_cnt, 0) + coalesce(b.cnt, 0)) as total
    from calendar c
    left join solo_counts s on s.day = c.day
    left join match_counts m on m.day = c.day
    left join boss_counts b on b.day = c.day
  ),
  active_days_only as (
    select
      day,
      day - (row_number() over (order by day))::int as grp
    from daily
    where total > 0
  ),
  streak_groups as (
    select
      min(day) as start_day,
      max(day) as end_day,
      count(*)::int as len
    from active_days_only
    group by grp
  ),
  streak_stats as (
    select
      coalesce((
        select len
        from streak_groups
        where end_day >= v_today - 1
        order by end_day desc
        limit 1
      ), 0) as current_streak,
      coalesce((select max(len) from streak_groups), 0) as longest_streak,
      (select count(*)::int from daily where total > 0) as active_days,
      (select coalesce(sum(total), 0)::int from daily) as total_activities
  )
  select jsonb_build_object(
    'days', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'day', to_char(d.day, 'YYYY-MM-DD'),
          'count', d.total,
          'breakdown', jsonb_build_object(
            'solo', d.solo,
            'arena', d.arena,
            'championship', d.championship,
            'boss', d.boss
          )
        )
        order by d.day asc
      )
      from daily d
    ), '[]'::jsonb),
    'currentStreak', st.current_streak,
    'longestStreak', st.longest_streak,
    'activeDays', st.active_days,
    'totalActivities', st.total_activities
  )
  into v_result
  from streak_stats st;

  return v_result;
end;
$$;

revoke all on function app.get_user_activity_heatmap(uuid, int) from public, anon;
grant execute on function app.get_user_activity_heatmap(uuid, int) to service_role, authenticated;
