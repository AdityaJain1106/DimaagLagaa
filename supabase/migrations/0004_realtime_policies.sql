-- Allow authenticated users to receive private Realtime broadcasts
drop policy if exists "authenticated can read realtime broadcasts" on realtime.messages;
create policy "authenticated can read realtime broadcasts"
on realtime.messages
for select
to authenticated
using (true);
