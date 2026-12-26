-- DimaagLagaa Initial Schema
-- Private `app` schema for all authoritative game tables.

create extension if not exists pgcrypto;

create schema if not exists app;

-- ============================================================================
-- Users
-- ============================================================================
create table app.users (
  id uuid primary key default gen_random_uuid(),
  firebase_uid text not null unique,
  email text not null unique,
  name text not null,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  avatar text,
  role text not null default 'USER' check (role in ('USER', 'ADMIN')),
  selected_language text not null default 'JAVA' check (selected_language in ('JAVA')),
  total_xp int not null default 0 check (total_xp >= 0),
  streak int not null default 0 check (streak >= 0),
  last_active_day date,
  created_at timestamptz not null default now()
);

create index idx_users_total_xp on app.users (total_xp desc, id asc);

-- ============================================================================
-- Question Bank (Public questions vs Private secrets)
-- ============================================================================
create table app.question_sets (
  id uuid primary key default gen_random_uuid(),
  set_number int not null,
  version int not null default 1,
  title text not null,
  status text not null default 'DRAFT' check (status in ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  created_at timestamptz not null default now(),
  unique (set_number, version)
);

create table app.questions (
  id uuid primary key default gen_random_uuid(),
  set_id uuid not null references app.question_sets(id) on delete cascade,
  round_number int not null check (round_number between 1 and 7),
  question_key text not null unique,
  type text not null check (type in ('MCQ', 'DEBUG', 'PARTIAL')),
  difficulty text not null check (difficulty in ('EASY', 'MEDIUM', 'HARD')),
  topic text not null,
  prompt text not null,
  time_limit_sec int not null check (time_limit_sec > 0),
  options jsonb,
  code jsonb,
  visible_tests jsonb not null default '[]'::jsonb,
  unique (set_id, round_number)
);

create table app.question_secrets (
  question_id uuid primary key references app.questions(id) on delete cascade,
  evaluation jsonb not null,
  code jsonb,
  explanation text,
  no_bug boolean not null default false
);

-- ============================================================================
-- Rooms & Lobby
-- ============================================================================
create table app.rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique check (room_code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$'),
  name text not null,
  host_id uuid not null references app.users(id),
  visibility text not null default 'PRIVATE' check (visibility in ('PRIVATE')),
  max_players int not null default 8 check (max_players between 2 and 8),
  status text not null default 'WAITING' check (status in ('WAITING', 'IN_MATCH', 'CLOSED')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index idx_rooms_status_expires on app.rooms (status, expires_at);

create table app.room_players (
  room_id uuid not null references app.rooms(id) on delete cascade,
  user_id uuid not null references app.users(id) on delete cascade,
  ready boolean not null default false,
  connected boolean not null default true,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

-- ============================================================================
-- Matches & Rounds
-- ============================================================================
create table app.matches (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references app.rooms(id),
  set_id uuid not null references app.question_sets(id),
  worker_id text,
  phase text not null check (
    phase in ('COUNTDOWN', 'ROUND_ACTIVE', 'ROUND_SETTLING', 'ROUND_REVIEW', 'MATCH_COMPLETE', 'ABANDONED')
  ),
  round_number int not null default 1 check (round_number between 1 and 7),
  phase_ends_at timestamptz,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create unique index idx_matches_one_live_per_room
  on app.matches (room_id)
  where phase not in ('MATCH_COMPLETE', 'ABANDONED');

create index idx_matches_due_phases
  on app.matches (phase_ends_at)
  where phase in ('COUNTDOWN', 'ROUND_ACTIVE', 'ROUND_SETTLING', 'ROUND_REVIEW');

create table app.match_participants (
  match_id uuid not null references app.matches(id) on delete cascade,
  user_id uuid not null references app.users(id) on delete cascade,
  language text not null default 'JAVA' check (language in ('JAVA')),
  disconnected_at timestamptz,
  left_at timestamptz,
  score int not null default 0,
  correct_count int not null default 0,
  total_solve_ms int not null default 0,
  first_correct_count int not null default 0,
  final_position int,
  primary key (match_id, user_id)
);

create index idx_match_participants_user on app.match_participants (user_id, match_id);

create table app.match_rounds (
  match_id uuid not null references app.matches(id) on delete cascade,
  round_number int not null check (round_number between 1 and 7),
  question_id uuid not null references app.questions(id),
  started_at timestamptz,
  deadline_at timestamptz,
  closed_at timestamptz,
  voided boolean not null default false,
  speed_bonus_awarded boolean not null default false,
  speed_bonus_reason text,
  primary key (match_id, round_number)
);

create table app.round_results (
  match_id uuid not null,
  round_number int not null,
  user_id uuid not null references app.users(id) on delete cascade,
  correct boolean not null default false,
  solve_ms int,
  base_points int not null default 0,
  speed_bonus int not null default 0,
  primary key (match_id, round_number, user_id),
  foreign key (match_id, round_number) references app.match_rounds(match_id, round_number) on delete cascade
);

-- ============================================================================
-- Next-stage Tables (created now for modular schema stability)
-- ============================================================================
create table app.solo_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.users(id) on delete cascade,
  mode text not null check (mode in ('QUICK', 'DAILY', 'PRACTICE')),
  question_ids uuid[] not null,
  position int not null default 0,
  started_at timestamptz not null default now(),
  deadline_at timestamptz,
  completed_at timestamptz
);

create table app.daily_challenges (
  day date primary key,
  question_ids uuid[] not null
);

create table app.achievements (
  user_id uuid not null references app.users(id) on delete cascade,
  key text not null,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- ============================================================================
-- Submissions & XP Ledger
-- ============================================================================
create table app.submissions (
  id uuid primary key default gen_random_uuid(),
  match_id uuid references app.matches(id) on delete cascade,
  solo_session_id uuid references app.solo_sessions(id) on delete cascade,
  question_id uuid not null references app.questions(id),
  user_id uuid not null references app.users(id) on delete cascade,
  attempt_number int not null check (attempt_number >= 1),
  client_request_id uuid not null,
  verdict text not null check (
    verdict in (
      'PENDING',
      'INTERNAL_ERROR',
      'COMPILE_ERROR',
      'TIME_LIMIT',
      'RUNTIME_ERROR',
      'WRONG_ANSWER',
      'ACCEPTED'
    )
  ),
  language text not null default 'JAVA' check (language in ('JAVA')),
  answer text not null check (char_length(answer) <= 8000),
  test_results jsonb not null default '[]'::jsonb,
  message text,
  received_at timestamptz not null default now(),
  solve_ms int,
  check (
    (match_id is not null and solo_session_id is null)
    or (match_id is null and solo_session_id is not null)
  ),
  unique (user_id, client_request_id)
);

create unique index idx_submissions_match_attempt
  on app.submissions (match_id, question_id, user_id, attempt_number)
  where match_id is not null and verdict <> 'INTERNAL_ERROR';

create unique index idx_submissions_one_pending_per_user
  on app.submissions (user_id)
  where verdict = 'PENDING';

create index idx_submissions_match_round_user
  on app.submissions (match_id, question_id, user_id, received_at desc);

create table app.xp_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.users(id) on delete cascade,
  amount int not null,
  source_type text not null check (source_type in ('SOLO_QUESTION', 'DAILY', 'MATCH_WIN')),
  source_id text not null,
  created_at timestamptz not null default now(),
  unique (user_id, source_type, source_id)
);

create index idx_xp_ledger_created_user on app.xp_ledger (created_at desc, user_id);
