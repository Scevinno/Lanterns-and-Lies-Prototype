-- Notifications only when the game isn't on screen (Nik, 20 Dec 2026). NOT YET APPLIED: apply it when the release goes out.
-- Each open page says "I'm on screen" every 10 seconds and "I'm gone" when it is hidden or closed. The game server skips
-- the notification of anyone with a fresh row. The word of a page that crashed is worth nothing after 25 seconds.
create table if not exists public.on_screen (
  user_id uuid not null references auth.users (id) on delete cascade,
  page uuid not null,
  until timestamptz not null,
  primary key (user_id, page)
);
-- Only the game server reads it, and players write only through the function below.
alter table public.on_screen enable row level security;
revoke all on table public.on_screen from public, anon, authenticated;
grant select, insert, update, delete on table public.on_screen to service_role;

create or replace function public.lnl_on_screen(p_page uuid, p_on boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or p_page is null then return; end if;
  delete from public.on_screen where user_id = auth.uid() and (until < now() or (page = p_page and p_on is not true));
  if p_on then
    insert into public.on_screen (user_id, page, until) values (auth.uid(), p_page, now() + interval '25 seconds')
      on conflict (user_id, page) do update set until = excluded.until;
  end if;
end $$;
revoke all on function public.lnl_on_screen(uuid, boolean) from public, anon;
grant execute on function public.lnl_on_screen(uuid, boolean) to authenticated;

-- To undo: drop function public.lnl_on_screen(uuid, boolean); drop table public.on_screen;
-- The site and the server both work without them (everyone is then notified, as before).
