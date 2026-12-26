-- Atomic Solo Question XP Award (once per user per question_key)
create or replace function app.award_solo_question_xp(
  p_user_id uuid,
  p_question_key text,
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
  values (p_user_id, p_amount, 'SOLO_QUESTION', p_question_key)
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
