-- Dati di Google Search Console copiati ogni giorno in Supabase (cron /api/site/gsc), per ragionare
-- su traffico organico e indicizzazione senza aprire il pannello e oltre i 16 mesi che tiene Google.
-- Solo il service role legge e scrive: RLS attiva, nessuna policy.

-- Totali del sito per giorno (numeri veri: senza la dimensione query Google non toglie le ricerche rare).
create table if not exists public.gsc_site_daily (
  day date primary key,
  clicks integer not null default 0, impressions integer not null default 0,
  ctr double precision not null default 0, position double precision not null default 0,
  updated_at timestamptz not null default now()
);

-- Totali per pagina e giorno.
create table if not exists public.gsc_page_daily (
  day date not null, page text not null,
  clicks integer not null default 0, impressions integer not null default 0,
  ctr double precision not null default 0, position double precision not null default 0,
  updated_at timestamptz not null default now(),
  primary key (day, page)
);
create index if not exists gsc_page_daily_page on public.gsc_page_daily (page);

-- Dettaglio per ricerca, pagina, paese e dispositivo. La chiave è l'hash dei cinque campi (calcolato
-- dal cron) perché ricerca e indirizzo insieme possono superare il limite di un indice.
create table if not exists public.gsc_query_daily (
  id text primary key,
  day date not null, query text not null, page text not null, country text not null, device text not null,
  clicks integer not null default 0, impressions integer not null default 0,
  ctr double precision not null default 0, position double precision not null default 0,
  updated_at timestamptz not null default now()
);
create index if not exists gsc_query_daily_day on public.gsc_query_daily (day);
create index if not exists gsc_query_daily_page on public.gsc_query_daily (page);
create index if not exists gsc_query_daily_query on public.gsc_query_daily (query);

-- Stato di indicizzazione di un indirizzo (URL Inspection): un giro di indirizzi al giorno.
create table if not exists public.gsc_url_inspection (
  url text primary key,
  inspected_at timestamptz not null default now(),
  verdict text, coverage_state text, indexing_state text, robots_txt_state text, page_fetch_state text,
  last_crawl_time timestamptz, crawled_as text, google_canonical text, user_canonical text,
  in_sitemap boolean, referring_urls integer, error text, raw jsonb
);
create index if not exists gsc_url_inspection_at on public.gsc_url_inspection (inspected_at);
create index if not exists gsc_url_inspection_cov on public.gsc_url_inspection (coverage_state);

-- Sitemap come le vede Google (inviate, lette, errori, quanti indirizzi).
create table if not exists public.gsc_sitemaps (
  path text primary key, type text, last_submitted timestamptz, last_downloaded timestamptz,
  is_pending boolean, errors integer, warnings integer, submitted integer, indexed integer,
  contents jsonb, fetched_at timestamptz not null default now()
);

-- Esito di ogni giro del cron.
create table if not exists public.gsc_runs (
  id bigint generated always as identity primary key,
  ran_at timestamptz not null default now(), ok boolean not null, summary jsonb
);

alter table public.gsc_site_daily enable row level security;
alter table public.gsc_page_daily enable row level security;
alter table public.gsc_query_daily enable row level security;
alter table public.gsc_url_inspection enable row level security;
alter table public.gsc_sitemaps enable row level security;
alter table public.gsc_runs enable row level security;
