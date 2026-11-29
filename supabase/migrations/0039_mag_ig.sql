-- Post Instagram da incorporare nel racconto di una gara del magazine. Applicata il 29/11/2026.
create table if not exists public.mag_ig (
  edition_id text not null, url text not null, pos integer not null default 0, added_at timestamptz not null default now(),
  primary key (edition_id, url)
);
alter table public.mag_ig enable row level security;
create policy mag_ig_read on public.mag_ig for select using (true);
