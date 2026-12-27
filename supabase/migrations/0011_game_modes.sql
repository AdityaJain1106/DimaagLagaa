-- Multi-mode support: MIX (7 rounds), MCQ_ONLY (10 rounds), CODE_ONLY (5 rounds)

alter table app.rooms
  add column if not exists mode text not null default 'MIX'
  check (mode in ('MIX', 'MCQ_ONLY', 'CODE_ONLY'));

alter table app.matches
  add column if not exists mode text not null default 'MIX'
  check (mode in ('MIX', 'MCQ_ONLY', 'CODE_ONLY'));

alter table app.matches
  add column if not exists total_rounds int not null default 7
  check (total_rounds in (5, 7, 10));

update app.matches set total_rounds = 7 where total_rounds is null;

alter table app.matches alter column set_id drop not null;

alter table app.matches drop constraint if exists matches_round_number_check;
alter table app.matches
  add constraint matches_round_number_check
  check (round_number between 1 and 10);

alter table app.match_rounds drop constraint if exists match_rounds_round_number_check;
alter table app.match_rounds
  add constraint match_rounds_round_number_check
  check (round_number between 1 and 10);

alter table app.solo_sessions drop constraint if exists solo_sessions_mode_check;
alter table app.solo_sessions
  add constraint solo_sessions_mode_check
  check (mode in ('QUICK', 'DAILY', 'PRACTICE', 'MIX', 'MCQ_ONLY', 'CODE_ONLY'));

-- Enforce total_rounds boundary inside atomic advance_phase RPC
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
    and round_number = p_expected_round
    and p_next_round between 1 and total_rounds;

  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$$;
