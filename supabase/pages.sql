-- Run once in Supabase: SQL Editor > New query > paste ALL of this > Run.
-- Safe to run again. Powers the Home, Ministries and Contact tabs of the admin.
-- Nothing here deletes anything. Row Level Security is switched on for each
-- new list straight after it is made.

-- Page text and photos edited in the admin (one row per edited item)
create table if not exists public.site_content (
  key         text primary key,
  value       text not null,
  updated_at  timestamptz not null default now()
);
alter table public.site_content enable row level security;

-- Ministries list
create table if not exists public.ministries (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);
alter table public.ministries enable row level security;

-- Parish staff list (contact = an email address or a phone number)
create table if not exists public.parish_staff (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  role        text not null,
  contact     text,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);
alter table public.parish_staff enable row level security;

-- Access rules: anyone may read; only signed-in staff may change.
-- Each rule is only added if it is not there already.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'site_content' and policyname = 'site_content public read') then
    create policy "site_content public read" on public.site_content for select using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'site_content' and policyname = 'site_content staff write') then
    create policy "site_content staff write" on public.site_content for all
      using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
  end if;

  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'ministries' and policyname = 'ministries public read') then
    create policy "ministries public read" on public.ministries for select using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'ministries' and policyname = 'ministries staff write') then
    create policy "ministries staff write" on public.ministries for all
      using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
  end if;

  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'parish_staff' and policyname = 'parish_staff public read') then
    create policy "parish_staff public read" on public.parish_staff for select using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'parish_staff' and policyname = 'parish_staff staff write') then
    create policy "parish_staff staff write" on public.parish_staff for all
      using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
  end if;
end $$;

-- Starting lists: what the site shows today (only added when the list is empty)
insert into public.ministries (name, description, sort_order)
select * from (values
  ('Ghanaian Catholic Charismatic Renewal', 'A prayer group devoted to praise, worship and the charismatic gifts of the Holy Spirit, meeting regularly at Blessed Maria Gabriella Parish. Part of the wider Ghanaian Catholic Charismatic Renewal — North America (GCCRNA) network of prayer groups across the continent.', 10),
  ('Choir & Music Ministry', 'Our choir leads the congregation in Ghanaian hymns, traditional drumming and joyful praise, bringing the sound of home into' || ' every Mass.', 20),
  ('Hospitality & Welcoming Committee', 'Greeting newcomers, ushering, and organizing fellowship after Mass so that every visitor feels the warmth of Ghanaian hospitality — Akwaaba.', 30),
  ('Women''s & Men''s Fellowship', 'Groups for the women and men of the community to grow together in prayer, mutual support, and service to the parish and wider community.', 40),
  ('Youth & Young Adults', 'Nurturing the next generation of Ghanaian Catholics — passing on the faith, language and culture through fellowship, mentorship and service.', 50),
  ('Cultural & Community Events', 'Celebrating feast days, Ghana''s national holidays, and community milestones together — food, dance, and fellowship included.', 60)
) as v(name, description, sort_order)
where not exists (select 1 from public.ministries);

insert into public.parish_staff (name, role, contact, sort_order)
select * from (values
  ('Fr. Matthew Eyerman', 'Pastor',                   'frmatteyerman@gmail.com',   10),
  ('Fr. Vinicio Jiménez', 'Associate Pastor',         '312-733-1068',              20),
  ('Cuca Vidal',          'Business Manager',         'cvidal@archchicago.org',    30),
  ('Johana Martinez',     'Administrative Assistant', '312-733-1068',              40),
  ('Michelle Saucedo',    'Secretary',                'misaucedo@archchicago.org', 50)
) as v(name, role, contact, sort_order)
where not exists (select 1 from public.parish_staff);
