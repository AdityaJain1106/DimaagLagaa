-- Weekly Pure DSA Challenges
alter table app.xp_ledger drop constraint if exists xp_ledger_source_type_check;
alter table app.xp_ledger
  add constraint xp_ledger_source_type_check
  check (source_type in ('SOLO_QUESTION', 'DAILY', 'MATCH_WIN', 'WEEKLY_CHALLENGE'));

create table if not exists app.weekly_challenges (
  id uuid primary key default gen_random_uuid(),
  week_key text not null,
  slug text not null unique,
  problem_number int not null,
  title text not null,
  topic text not null,
  difficulty text not null check (difficulty in ('EASY', 'MEDIUM', 'HARD')),
  xp_reward int not null default 40,
  prompt text not null,
  visible_tests jsonb not null default '[]'::jsonb,
  starter_by_lang jsonb not null,
  secret_by_lang jsonb not null,
  created_at timestamptz not null default now()
);

alter table app.weekly_challenges enable row level security;

create or replace function app.award_weekly_xp(
  p_user_id uuid,
  p_slug text,
  p_amount int
)
returns int
language plpgsql
security definer
set search_path = app, public
as $$
declare
  v_inserted int;
begin
  if p_amount <= 0 then
    return 0;
  end if;

  insert into app.xp_ledger (user_id, amount, source_type, source_id)
  values (p_user_id, p_amount, 'WEEKLY_CHALLENGE', p_slug)
  on conflict (user_id, source_type, source_id) do nothing;

  get diagnostics v_inserted = row_count;
  if v_inserted = 1 then
    update app.users
    set total_xp = total_xp + p_amount
    where id = p_user_id;
    return p_amount;
  end if;

  return 0;
end;
$$;
