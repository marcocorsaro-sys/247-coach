// ============================================================================
// Sitemap del sito pubblico 24/7 Coach, divisa per tipo di contenuto.
//   /sitemap.xml                 indice (elenca i file qui sotto e quelli degli atleti)
//   /sitemaps/static.xml         home, elenco gare, calcolatore, calendario, mappa, pagine coach
//   /sitemaps/races-{lang}.xml   schede gara, una per lingua (solo le versioni tradotte)
//   /sitemaps/facets-{lang}.xml  pagine sotto la gara: percorsi, giorno gara, viaggio, dati, articoli
//   /sitemaps/magazine.xml       magazine: indice, articoli e recap del dopo gara
//   /sitemaps/results.xml        risultati per edizione, classifiche per paese, convertitore
//   /athletes-sitemap/{n}        pagine atleta che superano la regola di qualità (5.000 per file)
// Ogni voce porta hreflang (solo lingue davvero tradotte + x-default, come in seoLangs.ts)
// e un lastmod preso da una data vera (riga del database o data della gara): mai "adesso".
// ============================================================================
import { IS_AI_APP } from "@/lib/branding";
import { DEFAULT_LANG, LANGS, SOURCE_LANG, isLang, racesPath, sitePath, type Lang } from "@/lib/i18n/config";
import { createPublicClient } from "@/lib/supabase/public";
import { createAdminClient } from "@/lib/supabase/admin";
import { listRaces, racePath, type Race } from "@/lib/site/races";
import { translationDatesMap, xDefaultLang } from "@/lib/site/seoLangs";
import { COACH_PAGES, coachPath } from "@/lib/site/coach";
import { EDITIONS, athletesPath, editionPath } from "@/lib/site/athletes";
import { RANK_COUNTRIES, equivPath, rankPath } from "@/lib/site/career";
import { recapPath, recentEditions } from "@/lib/site/magazineDesk";
import { TOPIC_FACET, dataFacetPath, dataFacetsFor, facetPath, facetsFor, type DataFacet } from "@/lib/site/facets";

export const SITE_BASE = (process.env.NEXT_PUBLIC_APP_URL ?? "https://247coachai.com").replace(/\/$/, "");
export const SITEMAPS_ON = IS_AI_APP;
/** Atleti candidati per file nella sitemap degli atleti (due URL ciascuno: inglese e italiano). */
export const ATHLETES_PER_FILE = 5000;

export type Entry = {
  /** percorso sul sito, con eventuale query (non ancora codificato per XML) */
  path: string;
  lastmod?: string;
  changefreq?: "daily" | "weekly" | "monthly";
  priority?: number;
  /** hreflang → percorso (x-default compreso) */
  alts?: Record<string, string>;
  /** risultati e recap: contenuti che compaiono qualche giorno dopo la loro data */
  late?: boolean;
};

// ---------------------------------------------------------------- XML
export const xmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
export const absUrl = (path: string) => `${SITE_BASE}${path}`;

export function xmlResponse(body: string, sMaxAge = 3600): Response {
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": `public, s-maxage=${sMaxAge}, stale-while-revalidate=86400`, "X-Robots-Tag": "noindex" } });
}

export function urlsetXml(entries: Entry[]): string {
  const rows = entries.map((e) => {
    const alts = e.alts ? Object.entries(e.alts).map(([hl, p]) => `<xhtml:link rel="alternate" hreflang="${xmlEsc(hl)}" href="${xmlEsc(absUrl(p))}"/>`).join("") : "";
    return `<url><loc>${xmlEsc(absUrl(e.path))}</loc>${alts}${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ""}${e.changefreq ? `<changefreq>${e.changefreq}</changefreq>` : ""}${e.priority != null ? `<priority>${e.priority.toFixed(1)}</priority>` : ""}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${rows.join("\n")}\n</urlset>`;
}

export function indexXml(items: { path: string; lastmod?: string }[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items.map((i) => `<sitemap><loc>${xmlEsc(absUrl(i.path))}</loc>${i.lastmod ? `<lastmod>${i.lastmod}</lastmod>` : ""}</sitemap>`).join("\n")}\n</sitemapindex>`;
}

// ---------------------------------------------------------------- date
/** Data W3C valida oppure niente: una data illeggibile non deve finire nella sitemap. */
function iso(d: string | null | undefined): string | undefined {
  if (!d) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  const t = Date.parse(d);
  return Number.isNaN(t) ? undefined : new Date(t).toISOString();
}
const ms = (d: string | null | undefined) => { const t = d ? Date.parse(d) : NaN; return Number.isNaN(t) ? 0 : t; };
/** La più recente fra più date (le assenti non contano). */
function latest(...ds: (string | null | undefined)[]): string | undefined {
  let best: string | undefined, bt = 0;
  for (const d of ds) { const t = ms(d); if (t > bt) { bt = t; best = d ?? undefined; } }
  return iso(best);
}

// ---------------------------------------------------------------- hreflang
function alts(langs: readonly Lang[], pathFor: (l: Lang) => string, xDefault: Lang = xDefaultLang(langs)): Record<string, string> {
  const out: Record<string, string> = Object.fromEntries(langs.map((l) => [l, pathFor(l)]));
  out["x-default"] = pathFor(xDefault);
  return out;
}
const BI: readonly Lang[] = ["en", "it"];

// ---------------------------------------------------------------- letture
/** Tutte le righe di una lettura: PostgREST ne restituisce al massimo 1.000 per richiesta. */
async function allRows<T>(read: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[] | null> {
  const out: T[] = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data, error } = await read(from, from + page - 1);
    if (error) return null;
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < page) break;
  }
  return out;
}

type RaceRow = Race & { updated_at?: string | null };
type DatesMap = Map<string, Map<string, string>>;
const hasTr = (m: DatesMap, id: string, lang: Lang) => lang === SOURCE_LANG || !!m.get(id)?.has(lang);
const langsOf = (m: DatesMap, id: string) => LANGS.filter((l) => hasTr(m, id, l));
const racesMax = (races: RaceRow[]) => latest(...races.map((r) => r.updated_at));

// ---------------------------------------------------------------- file della sitemap
export const CHILD_NAMES: string[] = ["static", ...LANGS.map((l) => `races-${l}`), ...LANGS.map((l) => `facets-${l}`), "magazine", "results"];

export async function staticEntries(): Promise<Entry[]> {
  const races = (await listRaces()) as RaceRow[];
  const catalogue = racesMax(races);
  const out: Entry[] = [];
  for (const lang of LANGS) {
    out.push({ path: sitePath(lang), lastmod: catalogue, changefreq: "daily", priority: lang === "en" || lang === "it" ? 1 : 0.8, alts: alts(LANGS, (l) => sitePath(l), DEFAULT_LANG) });
    out.push({ path: racesPath(lang), lastmod: catalogue, changefreq: "daily", priority: 0.9, alts: alts(LANGS, racesPath, DEFAULT_LANG) });
    out.push({ path: `/${lang}/calc`, changefreq: "monthly", priority: 0.8, alts: alts(LANGS, (l) => `/${l}/calc`, DEFAULT_LANG) });
  }
  for (const l of BI) {
    for (const k of COACH_PAGES) out.push({ path: coachPath(l, k), changefreq: "weekly", priority: k === "hub" ? 0.9 : 0.8, alts: alts(BI, (x) => coachPath(x, k), DEFAULT_LANG) });
    out.push({ path: `/${l}/calendar`, lastmod: catalogue, changefreq: "weekly", priority: 0.8, alts: alts(BI, (x) => `/${x}/calendar`, DEFAULT_LANG) });
    out.push({ path: `/${l}/map`, lastmod: catalogue, changefreq: "weekly", priority: 0.8, alts: alts(BI, (x) => `/${x}/map`, DEFAULT_LANG) });
  }
  out.push({ path: "/privacy", priority: 0.2 }, { path: "/terms", priority: 0.2 });
  return out;
}

type RacesData = { races: RaceRow[]; raceTr: DatesMap };
async function loadRaces(): Promise<RacesData> {
  const [races, raceTr] = await Promise.all([listRaces() as Promise<RaceRow[]>, translationDatesMap("event_race_translations")]);
  return { races, raceTr };
}
function raceEntriesFrom({ races, raceTr }: RacesData, lang: Lang): Entry[] {
  const out: Entry[] = [];
  for (const r of races) {
    if (!hasTr(raceTr, r.id, lang)) continue;
    out.push({ path: racePath(r, lang), lastmod: latest(r.updated_at, raceTr.get(r.id)?.get(lang)), changefreq: "weekly", priority: 0.8, alts: alts(langsOf(raceTr, r.id), (l) => racePath(r, l)) });
  }
  return out;
}
export async function raceEntries(lang: Lang): Promise<Entry[]> {
  return raceEntriesFrom(await loadRaces(), lang);
}

type ArtRow = { id: string; slug: string; topic: string; race_id: string; updated_at: string };
type FactsRow = { race_id: string; updated_at?: string | null; climate_at?: string | null; water_at?: string | null; shops_at?: string | null; official_at?: string | null; results_at?: string | null } & Record<string, unknown>;
/** Data della parte dei fatti che alimenta ogni facet dati (se la colonna c'è), altrimenti quella della riga. */
function dataFacetDate(f: FactsRow | null, df: DataFacet, lastReview: string | undefined): string | undefined {
  if (df === "reviews") return iso(lastReview);
  if (!f) return undefined;
  const own = df === "results" ? f.results_at : df === "weather" ? latest(f.climate_at, f.water_at) : df === "bikeshops" ? f.shops_at : f.official_at;
  return iso(own ?? undefined) ?? iso(f.updated_at ?? undefined);
}

type FacetsData = RacesData & { artTr: DatesMap; factsBy: Map<string, FactsRow>; revCount: Map<string, number>; revLast: Map<string, string>; withPlaces: Set<string>; artsBy: Map<string, ArtRow[]>; extra: Map<string, { id: string; legs: unknown; splits: unknown; logistics: unknown }> };
async function loadFacets(): Promise<FacetsData> {
  const sb = createPublicClient();
  const factsRead = async (cols: string) => allRows<FactsRow>((a, b) => sb.from("event_race_facts").select(cols).order("race_id").range(a, b));
  const [races, raceTr, artTr, arts, rx, pl, fxFull, rv] = await Promise.all([
    listRaces() as Promise<RaceRow[]>,
    translationDatesMap("event_race_translations"),
    translationDatesMap("event_race_article_translations"),
    // come nella pagina: fra più articoli dello stesso tema vale il più recente
    allRows<ArtRow>((a, b) => sb.from("event_race_articles").select("id,slug,topic,race_id,updated_at").eq("published", true).order("updated_at", { ascending: false }).order("id").range(a, b)),
    allRows<{ id: string; legs: unknown; splits: unknown; logistics: unknown }>((a, b) => sb.from("event_races").select("id,legs,splits,logistics").eq("status", "published").order("id").range(a, b)),
    allRows<{ race_id: string }>((a, b) => sb.from("event_race_places").select("race_id").eq("published", true).order("id").range(a, b)),
    factsRead("race_id,climate,bike_shops,official,results,updated_at,climate_at,water_at,shops_at,official_at,results_at"),
    allRows<{ race_id: string; created_at: string }>((a, b) => sb.from("event_race_reviews").select("race_id,created_at").eq("published", true).order("id").range(a, b)),
  ]);
  // se le colonne di data per sezione non fossero leggibili, si ripiega sulla data della riga
  const fx = fxFull ?? (await factsRead("race_id,climate,bike_shops,official,results,updated_at")) ?? [];
  const factsBy = new Map(fx.map((x) => [x.race_id, x]));
  const revCount = new Map<string, number>(), revLast = new Map<string, string>();
  for (const x of rv ?? []) {
    revCount.set(x.race_id, (revCount.get(x.race_id) ?? 0) + 1);
    if (ms(x.created_at) > ms(revLast.get(x.race_id))) revLast.set(x.race_id, x.created_at);
  }
  const withPlaces = new Set((pl ?? []).map((x) => x.race_id));
  const artsBy = new Map<string, ArtRow[]>();
  for (const a of arts ?? []) {
    if (!artsBy.has(a.race_id)) artsBy.set(a.race_id, []);
    artsBy.get(a.race_id)!.push(a);
  }
  const extra = new Map((rx ?? []).map((x) => [x.id, x]));
  return { races, raceTr, artTr, factsBy, revCount, revLast, withPlaces, artsBy, extra };
}
function facetEntriesFrom({ races, raceTr, artTr, factsBy, revCount, revLast, withPlaces, artsBy, extra }: FacetsData, lang: Lang): Entry[] {
  const out: Entry[] = [];
  for (const r of races) {
    const x = extra.get(r.id);
    if (!x) continue;
    const ra = artsBy.get(r.id) ?? [];
    const fs = facetsFor({ race: { legs: x.legs, splits: x.splits, logistics: x.logistics }, articles: ra, places: withPlaces.has(r.id) ? [1] : [] });
    const raceLangs = langsOf(raceTr, r.id);
    const base = (l: Lang) => racePath(r, l);
    if (raceLangs.includes(lang)) {
      const raceDate = latest(r.updated_at, raceTr.get(r.id)?.get(lang));
      for (const f of fs) {
        const a = ra.find((y) => TOPIC_FACET[y.topic] === f);
        const avail = a ? raceLangs.filter((l) => hasTr(artTr, a.id, l)) : raceLangs;
        if (!avail.includes(lang)) continue;
        out.push({ path: facetPath(base(lang), lang, f), lastmod: a ? latest(a.updated_at, artTr.get(a.id)?.get(lang)) : raceDate, changefreq: "monthly", priority: f === "bike" || f === "run" || f === "swim" ? 0.8 : 0.7, alts: alts(avail, (l) => facetPath(base(l), l, f)) });
      }
      const fr = factsBy.get(r.id) ?? null;
      for (const df of dataFacetsFor(fr, revCount.get(r.id) ?? 0)) {
        out.push({ path: dataFacetPath(base(lang), lang, df), lastmod: dataFacetDate(fr, df, revLast.get(r.id)), changefreq: df === "registration" || df === "results" ? "weekly" : "monthly", priority: df === "results" || df === "registration" || df === "weather" ? 0.8 : 0.6, alts: alts(raceLangs, (l) => dataFacetPath(base(l), l, df)) });
      }
    }
    // Articoli di altri temi (non assorbiti da un facet): hanno una pagina propria, indicizzabile
    // nelle lingue in cui l'articolo è tradotto.
    for (const a of ra) {
      const fa = TOPIC_FACET[a.topic];
      if (fa && fs.includes(fa)) continue;
      const avail = langsOf(artTr, a.id);
      if (!avail.includes(lang)) continue;
      out.push({ path: `${base(lang)}/${a.slug}`, lastmod: latest(a.updated_at, artTr.get(a.id)?.get(lang)), changefreq: "monthly", priority: 0.6, alts: alts(avail, (l) => `${base(l)}/${a.slug}`) });
    }
  }
  return out;
}

export async function facetEntries(lang: Lang): Promise<Entry[]> {
  return facetEntriesFrom(await loadFacets(), lang);
}

export async function magazineEntries(): Promise<Entry[]> {
  const sb = createPublicClient();
  const [magTr, posts] = await Promise.all([
    translationDatesMap("site_magazine_translations"),
    allRows<{ id: string; slug: string; updated_at: string }>((a, b) => sb.from("site_magazine_posts").select("id,slug,updated_at").eq("published", true).order("id").range(a, b)),
  ]);
  const mag = posts ?? [];
  const recaps = recentEditions(120, 60);
  const newest = latest(...mag.map((m) => m.updated_at), recaps[0] ? `${recaps[0].date}T20:00:00Z` : undefined);
  const out: Entry[] = [];
  for (const lang of LANGS) out.push({ path: `/${lang}/magazine`, lastmod: newest, changefreq: "daily", priority: 0.8, alts: alts(LANGS, (l) => `/${l}/magazine`, DEFAULT_LANG) });
  for (const m of mag) {
    const avail = langsOf(magTr, m.id);
    for (const lang of avail) out.push({ path: `/${lang}/magazine/${m.slug}`, lastmod: latest(m.updated_at, magTr.get(m.id)?.get(lang)), changefreq: "weekly", priority: 0.6, alts: alts(avail, (l) => `/${l}/magazine/${m.slug}`) });
  }
  // Recap del dopo gara: testo solo in inglese e italiano, datato alla sera della gara.
  for (const e of recaps) for (const l of BI) out.push({ path: recapPath(l, e.id), lastmod: iso(`${e.date}T20:00:00Z`), changefreq: "monthly", priority: 0.7, alts: alts(BI, (x) => recapPath(x, e.id), DEFAULT_LANG), late: true });
  return out;
}

export async function resultsEntries(): Promise<Entry[]> {
  const today = new Date().toISOString().slice(0, 10);
  const raced = EDITIONS.filter((e) => e.date <= today);
  // classifiche, convertitore e ricerca cambiano quando entra una nuova edizione
  const archive = raced.reduce<string | undefined>((m, e) => (!m || e.date > m ? e.date : m), undefined);
  const out: Entry[] = [];
  for (const l of BI) {
    out.push({ path: athletesPath(l), lastmod: archive, changefreq: "weekly", priority: 0.8, alts: alts(BI, athletesPath, DEFAULT_LANG) });
    out.push({ path: equivPath(l), lastmod: archive, changefreq: "monthly", priority: 0.8, alts: alts(BI, equivPath, DEFAULT_LANG) });
    out.push({ path: rankPath(l), lastmod: archive, changefreq: "weekly", priority: 0.7, alts: alts(BI, (x) => rankPath(x), DEFAULT_LANG) });
    // Classifiche per paese e distanza: URL con query, canonical su se stesse (vedi slugMetadata).
    for (const m of ["full", "half"] as const) for (const c of RANK_COUNTRIES) out.push({ path: rankPath(l, { c, m }), lastmod: archive, changefreq: "weekly", priority: 0.5, alts: alts(BI, (x) => rankPath(x, { c, m }), DEFAULT_LANG) });
    for (const e of EDITIONS) out.push({ path: editionPath(l, e.id), lastmod: e.date <= today ? iso(e.date) : undefined, changefreq: "monthly", priority: 0.6, alts: alts(BI, (x) => editionPath(x, e.id), DEFAULT_LANG), late: true });
  }
  return out;
}

/** Voci di un file della sitemap dal suo nome (senza .xml); null se il nome non esiste. */
export async function childEntries(name: string): Promise<Entry[] | null> {
  if (name === "static") return staticEntries();
  if (name === "magazine") return magazineEntries();
  if (name === "results") return resultsEntries();
  const m = /^(races|facets)-([a-z]{2})$/.exec(name);
  if (!m || !isLang(m[2])) return null;
  return m[1] === "races" ? raceEntries(m[2]) : facetEntries(m[2]);
}

/** Tutte le voci (atleti esclusi), per IndexNow: i dati delle gare si leggono una volta sola. */
export async function allEntries(): Promise<Entry[]> {
  const d = await loadFacets();
  return [
    ...(await staticEntries()),
    ...LANGS.flatMap((l) => raceEntriesFrom(d, l)),
    ...LANGS.flatMap((l) => facetEntriesFrom(d, l)),
    ...(await magazineEntries()),
    ...(await resultsEntries()),
  ];
}

// ---------------------------------------------------------------- atleti
// Nell'archivio ci sono oltre 560.000 atleti: metterli tutti in sitemap, su un dominio giovane,
// vuol dire chiedere a Google di scandire più di un milione di pagine quasi tutte sottili (una
// gara, pochi numeri). In sitemap va solo chi ha una scheda con sostanza.
//
// REGOLA PROVVISORIA, DA UNIFICARE: il ramo seo/athletes-magazine esporta da lib/site/athletes.ts
// la regola ufficiale di qualità (la stessa che decide index/noindex della scheda). Al merge,
// athleteInSitemap e ATHLETE_SITEMAP_MIN_FINISHES vanno sostituiti con quella, così sitemap e
// pagina dicono la stessa cosa. Qui manca la parte "nel primo 10% di categoria": richiede i
// risultati (ath_results), non basta la riga dell'atleta.
export const ATHLETE_SITEMAP_MIN_FINISHES = 3;
type AthRow = { slug: string; name: string | null; finishes: number | null };
/** Scheda atleta da proporre a Google: almeno 3 gare finite e un nome vero nell'indirizzo. */
export function athleteInSitemap(a: AthRow): boolean {
  if ((a.finishes ?? 0) < ATHLETE_SITEMAP_MIN_FINISHES) return false;
  const slug = a.slug ?? "", name = (a.name ?? "").trim();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return false;
  // senza lettere o quasi (numeri di pettorale, sigle), anonimi e segnaposto
  if ((slug.match(/[a-z]/g) ?? []).length < 4 || !slug.includes("-")) return false;
  if (/(^|-)(anonym|anonymous|unknown|athlete|atleta|private|tbd|null|deleted|removed)(-|$)/.test(slug)) return false;
  if (name.length < 4 || /^[\d\W_]+$/.test(name)) return false;
  return true;
}

/** Lettura delle righe atleta candidate: client di servizio (nessun limite di tempo), altrimenti pubblico. */
function athDb() {
  try { return createAdminClient(); } catch { return createPublicClient(); }
}

/** Quanti file servono per gli atleti (candidati = almeno ATHLETE_SITEMAP_MIN_FINISHES gare finite). */
export async function athleteSitemapPages(): Promise<number> {
  let count: number | null = null;
  try { count = (await athDb().from("ath_athletes").select("cid", { count: "exact", head: true }).gte("finishes", ATHLETE_SITEMAP_MIN_FINISHES)).count; } catch { count = null; }
  if (count == null) {
    try { count = (await createPublicClient().from("ath_athletes").select("cid", { count: "planned", head: true }).gte("finishes", ATHLETE_SITEMAP_MIN_FINISHES)).count ?? 0; } catch { count = 0; }
  }
  return Math.max(1, Math.ceil(count / ATHLETES_PER_FILE));
}

/** Slug degli atleti del file n (in ordine di slug, così i file restano stabili). null = lettura fallita;
 *  elenco vuoto = file oltre la fine. */
export async function athleteSitemapSlugs(n: number): Promise<string[] | null> {
  const db = athDb();
  const CHUNK = 1000; // PostgREST: al massimo 1.000 righe per richiesta
  const from = n * ATHLETES_PER_FILE;
  const reads = await Promise.all(Array.from({ length: ATHLETES_PER_FILE / CHUNK }, (_, i) =>
    db.from("ath_athletes").select("slug,name,finishes").gte("finishes", ATHLETE_SITEMAP_MIN_FINISHES).order("slug").range(from + i * CHUNK, from + (i + 1) * CHUNK - 1)));
  if (reads.some((r) => r.error)) return null;
  return reads.flatMap((r) => (r.data ?? []) as AthRow[]).filter(athleteInSitemap).map((a) => a.slug);
}
