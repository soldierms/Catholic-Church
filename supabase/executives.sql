-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.
-- Creates the table behind the admin "Executives" tab and loads the
-- current leaders so the public page looks the same as before.

create table if not exists public.executives (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  role        text not null,
  bio         text,
  photo_path  text,                          -- file inside the public "gallery" bucket
  category    text not null default 'officer' check (category in ('clergy','officer')),
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);

alter table public.executives enable row level security;

drop policy if exists "executives public read" on public.executives;
create policy "executives public read" on public.executives
  for select using (true);

drop policy if exists "executives staff write" on public.executives;
create policy "executives staff write" on public.executives
  for all using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

-- Only seed when the table is empty, so re-running is safe.
insert into public.executives (name, role, bio, category, sort_order)
select * from (values
  ('Rev. Stephen Opoku',      'Chaplain',       'Celebrates the Sunday Ghanaian Mass and the sacraments', 'clergy',  10),
  ('Mr. Daniel Mensah',       'Catechist',      'Leads catechesis and faith formation',                   'clergy',  20),
  ('Mr. Francis Sarfo Kantanka','President',    'Leads the council and represents the community — a founding member of the community, serving as Secretary of its first Interim Executive Committee in 2006', 'officer', 10),
  ('Nana Yaw Adade',          'Vice President', 'Supports the President and deputises as needed',         'officer', 20),
  ('Mr. Ntim Frimpong',       'Secretary',      'Keeps records and community correspondence',             'officer', 30),
  ('Ernest Assan',            'Vice Secretary', 'Assists with minutes and communications',                'officer', 40)
) as v(name, role, bio, category, sort_order)
where not exists (select 1 from public.executives);
