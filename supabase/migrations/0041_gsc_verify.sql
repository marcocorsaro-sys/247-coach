-- File di verifica di Google per il service account di Search Console (vedi lib/server/gsc.ts):
-- il sito risponde a /google….html solo per i nomi scritti qui. Applicata il 21/12/2026.
create table if not exists public.gsc_verify (
  file text primary key, created_at timestamptz not null default now()
);
alter table public.gsc_verify enable row level security;
