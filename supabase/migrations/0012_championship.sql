-- Championship Mode: 8 -> 4 -> 2 -> 1 (or 4 -> 2 -> 1) single-elimination tournament

alter table app.rooms
  add column if not exists format text not null default 'STANDARD'
  check (format in ('STANDARD', 'CHAMPIONSHIP'));

alter table app.matches
  add column if not exists format text not null default 'STANDARD'
  check (format in ('STANDARD', 'CHAMPIONSHIP'));

alter table app.matches
  add column if not exists championship_stage text
  check (championship_stage in ('QF', 'SF', 'FINAL'));

alter table app.matches
  add column if not exists championship_spots int;

alter table app.matches
  add column if not exists sudden_death_count int not null default 0;

alter table app.matches drop constraint if exists matches_total_rounds_check;
alter table app.matches
  add constraint matches_total_rounds_check
  check (total_rounds in (2, 3, 5, 7, 10));

alter table app.match_participants
  add column if not exists championship_status text not null default 'ACTIVE'
  check (championship_status in ('ACTIVE', 'QUALIFIED', 'ELIMINATED', 'CHAMPION'));

alter table app.match_participants
  add column if not exists eliminated_round int;

alter table app.match_participants
  add column if not exists qualified_round int;

alter table app.match_participants
  add column if not exists qualified_at timestamptz;

alter table app.match_participants
  add column if not exists mcq_cooldown_until timestamptz;

alter table app.match_rounds
  add column if not exists stage text
  check (stage in ('QF', 'SF', 'FINAL'));

alter table app.match_rounds
  add column if not exists spots_total int;

-- Atomic slot claiming RPC for Championship Mode:
-- Locks the match row with FOR UPDATE so concurrent accepted submissions
-- can never both claim the final qualifying slot.
create or replace function app.claim_championship_slot(
  p_match_id uuid,
  p_round_number int,
  p_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = app, public
as $$
declare
  v_match record;
  v_part record;
  v_qualified_count int;
  v_spots_limit int;
begin
  select id, format, phase, round_number, championship_spots
  into v_match
  from app.matches
  where id = p_match_id
  for update;

  if not found or v_match.format <> 'CHAMPIONSHIP' or v_match.phase <> 'ROUND_ACTIVE' or v_match.round_number <> p_round_number then
    return jsonb_build_object(
      'slot_claimed', false,
      'qualified_count', 0,
      'spots_limit', coalesce(v_match.championship_spots, 0),
      'round_full', true
    );
  end if;

  v_spots_limit := coalesce(v_match.championship_spots, 1);

  select user_id, championship_status
  into v_part
  from app.match_participants
  where match_id = p_match_id
    and user_id = p_user_id
    and left_at is null
  for update;

  if not found or v_part.championship_status <> 'ACTIVE' then
    select count(*) into v_qualified_count
    from app.match_participants
    where match_id = p_match_id and championship_status = 'QUALIFIED';

    return jsonb_build_object(
      'slot_claimed', false,
      'qualified_count', v_qualified_count,
      'spots_limit', v_spots_limit,
      'round_full', v_qualified_count >= v_spots_limit
    );
  end if;

  select count(*) into v_qualified_count
  from app.match_participants
  where match_id = p_match_id
    and championship_status = 'QUALIFIED';

  if v_qualified_count >= v_spots_limit then
    return jsonb_build_object(
      'slot_claimed', false,
      'qualified_count', v_qualified_count,
      'spots_limit', v_spots_limit,
      'round_full', true
    );
  end if;

  update app.match_participants
  set
    championship_status = 'QUALIFIED',
    qualified_round = p_round_number,
    qualified_at = now()
  where match_id = p_match_id
    and user_id = p_user_id;

  v_qualified_count := v_qualified_count + 1;

  return jsonb_build_object(
    'slot_claimed', true,
    'qualified_count', v_qualified_count,
    'spots_limit', v_spots_limit,
    'round_full', v_qualified_count >= v_spots_limit
  );
end;
$$;

-- Idempotent Championship bonus XP award (winner / runner-up)
create or replace function app.award_championship_xp(
  p_match_id uuid,
  p_user_id uuid,
  p_amount int,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = app, public
as $$
declare
  v_inserted int;
begin
  if p_amount <= 0 then
    return;
  end if;

  insert into app.xp_ledger (user_id, source_type, source_id, amount, reason)
  values (p_user_id, 'CHAMPIONSHIP_BONUS', p_match_id, p_amount, p_reason)
  on conflict (user_id, source_type, source_id) do nothing;

  get diagnostics v_inserted = row_count;
  if v_inserted = 1 then
    update app.users
    set total_xp = total_xp + p_amount
    where id = p_user_id;
  end if;
end;
$$;

revoke all on function app.claim_championship_slot(uuid, int, uuid) from public, anon, authenticated;
revoke all on function app.award_championship_xp(uuid, uuid, int, text) from public, anon, authenticated;
