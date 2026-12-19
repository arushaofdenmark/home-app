-- Homes, home projects, quotes and a shared vendor directory.
-- Vendors are one master list for the whole household. What a vendor *is* comes from
-- its categories, and each category belongs to a domain ('home', 'insurance', 'finance',
-- 'health', 'utilities', 'auto', 'other'). Each screen asks for the domains it cares about,
-- so a project quote only offers home trades, never the tax accountant.

create table public.vendor_categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  domain text not null default 'other',
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (household_id, name)
);

create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,                 -- company, or the person's name for a sole trader
  category_ids uuid[] not null default '{}',
  phone text, email text, website text, address text,
  account_info text,                  -- account / policy / member numbers
  rate numeric(12,2), rate_unit text, -- e.g. 145 / 'hour'
  insured boolean,                    -- insured / licensed
  referred_by text,
  rating smallint check (rating between 1 and 5),
  notes text,
  archived boolean not null default false,
  airtable_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index vendors_categories_idx on public.vendors using gin (category_ids);

create table public.vendor_contacts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  name text not null, role text, phone text, email text,
  is_primary boolean not null default false,
  notes text,
  airtable_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.homes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  kind text,                          -- house, apartment, ...
  address text,
  purchased_on date, purchase_price numeric(12,2),
  sold_on date,
  year_built int, square_feet int,
  roof_replaced_on date, deck_size text,
  budget numeric(12,2),               -- overall improvement budget
  annual_budget numeric(12,2),        -- yearly maintenance / improvement budget
  zillow_url text, storage_url text,
  mortgagee text,
  notes text,
  photo_path text,
  position int not null default 0,
  airtable_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.home_projects (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  home_id uuid references public.homes(id) on delete set null,
  name text not null,
  area text,                          -- room or part of the home (Kitchen, Garage, Roof…)
  category text,                      -- trade / system (Heating, Walls…)
  status text not null default 'planned' check (status in ('idea','planned','next','in_progress','done','cancelled')),
  priority smallint check (priority between 1 and 5), -- 1 highest … 5 lowest
  budget numeric(12,2),
  final_cost numeric(12,2),
  payment_pending boolean not null default false,
  diy boolean not null default false, -- done by us
  started_on date, completed_on date,
  vendor_id uuid references public.vendors(id) on delete set null, -- who was hired
  receipt_url text,
  notes text,
  airtable_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index home_projects_home_idx on public.home_projects(home_id);
create index home_projects_vendor_idx on public.home_projects(vendor_id);

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  vendor_id uuid references public.vendors(id) on delete set null,
  project_ids uuid[] not null default '{}', -- one quote can cover several projects (a bundle)
  amount numeric(12,2),
  quoted_on date,
  kind text,                          -- repair, replace, remove
  accepted boolean not null default false,
  archived boolean not null default false,
  notes text,
  airtable_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index quotes_vendor_idx on public.quotes(vendor_id);
create index quotes_projects_idx on public.quotes using gin (project_ids);

-- Products, ideas, research notes and manuals. Linked to a project, a home, or neither.
create table public.home_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  kind text not null check (kind in ('product','idea','resource','document')),
  home_id uuid references public.homes(id) on delete set null,
  project_id uuid references public.home_projects(id) on delete set null,
  name text not null,
  category text, source text, price numeric(12,2), url text,
  status text,
  notes text,
  airtable_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index home_items_project_idx on public.home_items(project_id);

-- Files for any record: photos, invoices, COIs, quote PDFs. owner_table + owner_id point at the record.
create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  owner_table text not null,
  owner_id uuid not null,
  role text not null default 'file',  -- photo, invoice, coi, quote, receipt, file
  storage_path text not null,
  thumb_path text,
  filename text, mime text, size int, width int, height int,
  position int not null default 0,
  airtable_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index attachments_owner_idx on public.attachments(owner_table, owner_id);

do $$
declare t text;
begin
  foreach t in array array['vendor_categories','vendors','vendor_contacts','homes','home_projects','quotes','home_items','attachments'] loop
    execute format('create index %1$s_household_updated_idx on public.%1$s (household_id, updated_at)', t);
    execute format('create trigger %1$s_updated_at before update on public.%1$s for each row execute function public.set_updated_at()', t);
    execute format('alter table public.%s enable row level security', t);
    execute format('create policy "members read" on public.%s for select using (private.is_household_member(household_id))', t);
    execute format('create policy "members insert" on public.%s for insert with check (private.is_household_member(household_id))', t);
    execute format('create policy "members update" on public.%s for update using (private.is_household_member(household_id)) with check (private.is_household_member(household_id))', t);
    execute format('create policy "members delete" on public.%s for delete using (private.is_household_member(household_id))', t);
  end loop;
end $$;

-- Private bucket for all non-recipe files, path <household_id>/<owner_table>/<owner_id>/<file>
insert into storage.buckets (id, name, public) values ('files', 'files', false) on conflict do nothing;
create policy "household files read" on storage.objects for select using (bucket_id = 'files' and private.is_household_member(((storage.foldername(name))[1])::uuid));
create policy "household files insert" on storage.objects for insert with check (bucket_id = 'files' and private.is_household_member(((storage.foldername(name))[1])::uuid));
create policy "household files update" on storage.objects for update using (bucket_id = 'files' and private.is_household_member(((storage.foldername(name))[1])::uuid));
create policy "household files delete" on storage.objects for delete using (bucket_id = 'files' and private.is_household_member(((storage.foldername(name))[1])::uuid));
