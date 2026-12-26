-- Contact Us / Bug Report feedback table
create table if not exists app.feedback (
  id uuid primary key default gen_random_uuid(),
  contact text not null,
  category text not null check (category in ('BUG', 'JUDGE', 'QUESTION', 'OTHER')),
  message text not null check (char_length(message) between 5 and 2000),
  created_at timestamptz not null default now()
);

alter table app.feedback enable row level security;
