-- Allow JAVA, CPP, and PYTHON across users, match_participants, and submissions

alter table app.users drop constraint if exists users_selected_language_check;
alter table app.users
  add constraint users_selected_language_check
  check (selected_language in ('JAVA', 'CPP', 'PYTHON'));

alter table app.match_participants drop constraint if exists match_participants_language_check;
alter table app.match_participants
  add constraint match_participants_language_check
  check (language in ('JAVA', 'CPP', 'PYTHON'));

alter table app.submissions drop constraint if exists submissions_language_check;
alter table app.submissions
  add constraint submissions_language_check
  check (language in ('JAVA', 'CPP', 'PYTHON'));
