-- Scope private Realtime channel subscriptions to actual room/match members
drop policy if exists "authenticated can read realtime broadcasts" on realtime.messages;

create policy "members can read scoped realtime broadcasts"
on realtime.messages
for select
to authenticated
using (
  -- room:<ROOM_CODE>
  (
    realtime.topic() like 'room:%'
    and exists (
      select 1
      from app.rooms r
      join app.room_players rp on rp.room_id = r.id
      where r.room_code = substring(realtime.topic() from 6)
        and rp.user_id = auth.uid()
    )
  )
  or
  -- match:<MATCH_ID>:user:<USER_ID>
  (
    realtime.topic() ~ '^match:[0-9a-f-]{36}:user:[0-9a-f-]{36}$'
    and split_part(realtime.topic(), ':', 4) = auth.uid()::text
    and exists (
      select 1
      from app.match_participants mp
      where mp.match_id = split_part(realtime.topic(), ':', 2)::uuid
        and mp.user_id = auth.uid()
    )
  )
  or
  -- match:<MATCH_ID>
  (
    realtime.topic() ~ '^match:[0-9a-f-]{36}$'
    and exists (
      select 1
      from app.match_participants mp
      where mp.match_id = split_part(realtime.topic(), ':', 2)::uuid
        and mp.user_id = auth.uid()
    )
  )
);
