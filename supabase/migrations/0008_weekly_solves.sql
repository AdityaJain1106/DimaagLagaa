-- Weekly Challenge attempt start tracking & fastest-solver leaderboard
create table if not exists app.weekly_attempts (
  challenge_slug text not null,
  user_id uuid not null references app.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  primary key (challenge_slug, user_id)
);

create table if not exists app.weekly_solves (
  challenge_slug text not null,
  user_id uuid not null references app.users(id) on delete cascade,
  language text not null check (language in ('JAVA', 'CPP', 'PYTHON')),
  solve_ms int not null check (solve_ms >= 0),
  solved_at timestamptz not null default now(),
  primary key (challenge_slug, user_id)
);

create index if not exists idx_weekly_solves_rank
  on app.weekly_solves (challenge_slug, solve_ms asc, solved_at asc);

alter table app.weekly_attempts enable row level security;
alter table app.weekly_solves enable row level security;
