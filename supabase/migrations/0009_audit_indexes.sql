-- Audit performance indexes
create index if not exists idx_matches_room_id
  on app.matches (room_id);

create index if not exists idx_submissions_user_rate_limit
  on app.submissions (user_id, received_at desc);

create index if not exists idx_xp_ledger_user_created
  on app.xp_ledger (user_id, created_at desc);
