-- Giro giornaliero SEO/GEO (attività programmata di Claude, ogni mattina): una riga al giorno con i
-- numeri, il lavoro fatto e il testo del resoconto, che /api/site/seo-telegram manda a Marco su Telegram.
-- seo_prompt_tests: i prompt senza marchio provati a rotazione sugli assistenti AI. Applicata il 21/12/2026.
create table if not exists public.seo_daily_log (
  day date primary key,
  created_at timestamptz not null default now(),
  metrics jsonb, work text, telegram_text text, telegram_sent_at timestamptz
);
alter table public.seo_daily_log enable row level security;
create table if not exists public.seo_prompt_tests (
  id bigint generated always as identity primary key,
  day date not null, engine text not null, prompt text not null,
  cited boolean not null, cited_url text, competitors text, note text
);
create index if not exists seo_prompt_tests_day on public.seo_prompt_tests (day);
alter table public.seo_prompt_tests enable row level security;
