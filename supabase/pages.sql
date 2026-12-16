-- Run once in Supabase: Dashboard > SQL Editor > New query > paste ALL of
-- this > Run. Safe to run again. Powers the admin's Home, Ministries and
-- Contact tabs.

-- 1. Page text and photos. One row per edited item; an item with no row
--    shows the text the page was built with.
create table if not exists public.site_content (
  key         text primary key,            -- e.g. 'home.hero.title'
  value       text not null,
  updated_at  timestamptz not null default now()
);

-- 2. Ministries & groups (Ministries page list).
create table if not exists public.ministries (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);

-- 3. Parish staff (Contact page list).
create table if not exists public.parish_staff (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  role        text not null,
  contact     text,                         -- an email address or a phone number
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);

-- Everyone can read; only signed-in staff can change anything.
do $$
declare t text;
begin
  foreach t in array array['site_content', 'ministries', 'parish_staff'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%s public read" on public.%I', t, t);
    execute format('create policy "%s public read" on public.%I for select using (true)', t, t);
    execute format('drop policy if exists "%s staff write" on public.%I', t, t);
    execute format('create policy "%s staff write" on public.%I for all using (auth.role() = ''authenticated'') with check (auth.role() = ''authenticated'')', t, t);
  end loop;
end $$;

-- Seed the lists with what the site shows today (only when empty).
insert into public.ministries (name, description, sort_order)
select * from (values
  ('Ghanaian Catholic Charismatic Renewal', 'A prayer group devoted to praise, worship and the charismatic gifts of the Holy Spirit, meeting regularly at Blessed Maria Gabriella Parish. Part of the wider Ghanaian Catholic Charismatic Renewal — North America (GCCRNA) network of prayer groups across the continent.', 10),
  ('Choir & Music Ministry', 'Our choir leads the congregation in Ghanaian hymns, traditional drumming and joyful praise, bringing the sound of home into every Mass.', 20),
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
