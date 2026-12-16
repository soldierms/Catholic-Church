-- Run once in Supabase: SQL Editor > New query > paste ALL of this > Run.
-- Safe to run again. Powers the Contact page message form and the Messages
-- tab of the admin. Nothing here deletes anything.

-- Messages sent with the Contact page form
create table if not exists public.messages (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 120),
  email       text check (email is null or char_length(email) <= 200),
  phone       text check (phone is null or char_length(phone) <= 40),
  topic       text check (topic is null or char_length(topic) <= 120),
  message     text not null check (char_length(message) between 1 and 5000),
  is_read     boolean not null default false,
  created_at  timestamptz not null default now(),
  constraint messages_has_contact check (email is not null or phone is not null)
);
alter table public.messages enable row level security;

-- Access rules: any visitor may send a message, but only signed-in staff
-- may read, mark or remove messages. Each rule is added only if missing.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'messages' and policyname = 'messages anyone can send') then
    create policy "messages anyone can send" on public.messages for insert
      to anon, authenticated with check (is_read = false);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'messages' and policyname = 'messages staff manage') then
    create policy "messages staff manage" on public.messages for all
      using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
  end if;
end $$;
