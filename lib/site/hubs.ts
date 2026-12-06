// ============================================================================
// Pagine hub del catalogo gare: per paese, continente, mese, distanza, tipo di
// nuoto e classifiche dei percorsi (247 Speed Index, dislivello bici, temperatura
// dell'aria e dell'acqua, vento). Tutto nasce dai dati già in catalogo:
// event_races, event_race_facts (meteo storico, mare, coordinate) e raceStats.
// Un hub esiste solo se ha almeno HUB_MIN gare e non è la copia di un altro
// (es. "Africa" con le sole gare del Sudafrica non viene creato).
// Testi in inglese, italiano, tedesco, francese e spagnolo (qui e in lib/site/hubsI18n): le altre lingue non hanno hub.
// Per la sitemap: listHubPaths(lang).
// ============================================================================
import { createPublicClient } from "@/lib/supabase/public";
import { LOCALE, type Lang } from "@/lib/i18n/config";
import { listRaces, racePath, raceTitle, type Race, type Water } from "./races";
import { raceStatsFor } from "./raceStats";
import { DE, ES, FR } from "./hubsI18n";
import {
  CONT, CONTS, COUNTRIES, DIST_SLUG, HUB_LANGS, HUB_MIN, MONTH, countryOf, hubLang, hubPath, hubsPath, inMonth, monthOf, monthSlug,
  type Cont, type Country, type HubLang,
} from "./hubGeo";

export type Dist = "full" | "half";
export type HubRace = {
  r: Race; title: string; href: string; c: Country | null; month: number | null; upcoming: boolean;
  idx: number | null; tmax: number | null; waterC: number | null; wind: number | null; lat: number | null; lon: number | null;
};
const today = () => new Date().toISOString().slice(0, 10);
const num = (v: unknown): number | null => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
/** "Ironman 70.3 Alghero": titolo con la serie, senza "70.3" ripetuto. */
export const cleanTitle = (r: Pick<Race, "series" | "distance" | "name">) => raceTitle(r).replace(/(70\.3\s+){2,}/g, "70.3 ").replace(/(70\.3 .*?)\s+70\.3$/, "$1");

type FactRow = { race_id: string; lat: unknown; lon: unknown; tmax: unknown; wind: unknown; water_c: unknown };
// Memoria di processo per un'ora: footer e schede gara chiedono questi elenchi a ogni pagina, e la
// build prepara circa 2.000 pagine. Una lettura per lingua e per processo, non una per pagina.
const TTL = 3600_000;
const memo = new Map<string, { at: number; p: Promise<unknown> }>();
function hourly<T>(key: string, load: () => Promise<T>, keep: (v: T) => boolean): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.p as Promise<T>;
  const p = load();
  memo.set(key, { at: Date.now(), p });
  // un risultato vuoto (database che non risponde) non resta in memoria
  p.then((v) => { if (!keep(v)) memo.delete(key); }, () => memo.delete(key));
  return p;
}
const loadFacts = () => hourly("facts", async () => {
  const facts = new Map<string, FactRow>();
  try {
    const { data } = await createPublicClient().from("event_race_facts").select("race_id,lat,lon,tmax:climate->tmax_avg,wind:climate->wind_avg_kmh,water_c:water->avg_c").limit(2000);
    for (const f of (data ?? []) as unknown as FactRow[]) facts.set(f.race_id, f);
  } catch { /* senza facts restano paese, mese, distanza e Speed Index */ }
  return facts;
}, (m) => m.size > 0);
/** Gare del catalogo nella lingua data (stessa lettura di listRaces, tenuta in memoria per un'ora). */
export const racesMemo = (lang: Lang): Promise<Race[]> => hourly(`races:${lang}`, () => listRaces(lang), (r) => r.length > 0);
/** Gare del catalogo con i dati che servono agli hub. Senza i "facts" le pagine escono lo stesso, con meno colonne. */
export const loadHubRaces = (lang: Lang): Promise<HubRace[]> => hourly(`hub:${lang}`, async () => {
  const [races, facts] = await Promise.all([racesMemo(lang), loadFacts()]);
  return enrich(races, lang, facts);
}, (r) => r.length > 0 && r.some((x) => x.lat != null));
export function enrich(races: Race[], lang: Lang, facts?: Map<string, FactRow>): HubRace[] {
  const t = today();
  return races.map((r) => {
    const f = facts?.get(r.id), d = raceStatsFor(r.slug)?.diff.finish;
    return {
      r, title: cleanTitle(r), href: racePath(r, lang), c: countryOf(r.country), month: monthOf(r.race_date), upcoming: Boolean(r.race_date && r.race_date >= t),
      idx: d == null ? null : Math.round((100 - d) * 10) / 10, tmax: num(f?.tmax), waterC: num(f?.water_c), wind: num(f?.wind), lat: num(f?.lat), lon: num(f?.lon),
    };
  });
}

// ---------------------------------------------------------------- definizione degli hub
export type RankKey = "fastest" | "hardest" | "flattest" | "hilliest" | "hottest" | "coolest" | "warmwater" | "coldwater" | "windiest";
export const RANK_KEYS: RankKey[] = ["fastest", "hardest", "flattest", "hilliest", "hottest", "coolest", "warmwater", "coldwater", "windiest"];
export type Metric = "idx" | "dplus" | "tmax" | "water" | "wind";
const RANK: Record<RankKey, { metric: Metric; dir: 1 | -1 }> = {
  fastest: { metric: "idx", dir: -1 }, hardest: { metric: "idx", dir: 1 }, flattest: { metric: "dplus", dir: 1 }, hilliest: { metric: "dplus", dir: -1 },
  hottest: { metric: "tmax", dir: -1 }, coolest: { metric: "tmax", dir: 1 }, warmwater: { metric: "water", dir: -1 }, coldwater: { metric: "water", dir: 1 }, windiest: { metric: "wind", dir: -1 },
};
export const metricOf = (x: HubRace, m: Metric): number | null => (m === "idx" ? x.idx : m === "dplus" ? x.r.bike_dplus_m : m === "tmax" ? x.tmax : m === "water" ? x.waterC : x.wind);
/** Quante gare entrano in una classifica: al massimo 12 e mai più di metà, così "più veloci" e "più duri" non si sovrappongono. */
const RANK_MAX = 12;

export type HubKind = "country" | "continent" | "month" | "distance" | "swim" | "rank";
export type Hub = {
  id: string; kind: HubKind; races: HubRace[];
  country?: Country; cont?: Cont; month?: number; dist?: Dist; water?: Water; rank?: RankKey; metric?: Metric; pool?: number;
};
const WATERS: Water[] = ["mare", "lago", "fiume"];
/** Ordine di lettura: prima le gare ancora da correre per data, poi quelle già corse. */
const byDate = (a: HubRace, b: HubRace) => Number(b.upcoming) - Number(a.upcoming) || (a.r.race_date ?? "9").localeCompare(b.r.race_date ?? "9");

export function buildHubs(all: HubRace[]): Hub[] {
  const out: Hub[] = [], seen = new Set<string>();
  const push = (h: Hub) => {
    if (h.races.length < HUB_MIN) return;
    // stesso insieme di gare di un hub già creato: sarebbe un doppione
    const sig = h.kind === "rank" ? `rank:${h.id}` : h.races.map((x) => x.r.id).sort().join(",");
    if (seen.has(sig)) return;
    seen.add(sig); out.push(h);
  };
  const sorted = all.slice().sort(byDate);
  for (const c of COUNTRIES) push({ id: `c-${c.cc}`, kind: "country", country: c, races: sorted.filter((x) => x.c?.cc === c.cc) });
  for (const k of CONTS) push({ id: `k-${k}`, kind: "continent", cont: k, races: sorted.filter((x) => x.c?.cont === k) });
  for (let m = 1; m <= 12; m++) push({ id: `m-${m}`, kind: "month", month: m, races: sorted.filter((x) => x.month === m) });
  for (const d of ["full", "half"] as Dist[]) push({ id: `d-${d}`, kind: "distance", dist: d, races: sorted.filter((x) => x.r.distance === d) });
  for (const w of WATERS) push({ id: `w-${w}`, kind: "swim", water: w, races: sorted.filter((x) => x.r.water_type === w) });
  for (const key of RANK_KEYS) for (const d of ["full", "half"] as Dist[]) {
    const { metric, dir } = RANK[key];
    const pool = all.filter((x) => x.r.distance === d && metricOf(x, metric) != null);
    const n = Math.min(RANK_MAX, Math.floor(pool.length / 2));
    const races = pool.sort((a, b) => dir * ((metricOf(a, metric) as number) - (metricOf(b, metric) as number)) || a.title.localeCompare(b.title)).slice(0, n);
    // una classifica dove tutti hanno lo stesso valore non dice niente
    if (races.length && metricOf(races[0], metric) === metricOf(races[races.length - 1], metric)) continue;
    push({ id: `r-${key}-${d}`, kind: "rank", rank: key, dist: d, metric, pool: pool.length, races });
  }
  return out;
}

// ---------------------------------------------------------------- slug e indirizzi
const D_SLUG = { full: "ironman", half: "70-3" } as const;
const RANK_SLUG: Record<HubLang, Record<RankKey, string>> = {
  en: {
    fastest: "fastest-{d}-courses", hardest: "hardest-{d}-courses", flattest: "flattest-{d}-bike-courses", hilliest: "hilliest-{d}-bike-courses",
    hottest: "hottest-{d}-races", coolest: "coolest-{d}-races", warmwater: "{d}-warmest-water", coldwater: "{d}-coldest-water", windiest: "windiest-{d}-races",
  },
  it: {
    fastest: "{d}-piu-veloci", hardest: "{d}-piu-duri", flattest: "{d}-bici-piu-piatta", hilliest: "{d}-bici-con-piu-dislivello",
    hottest: "{d}-piu-caldi", coolest: "{d}-piu-freschi", warmwater: "{d}-acqua-piu-calda", coldwater: "{d}-acqua-piu-fredda", windiest: "{d}-piu-ventosi",
  },
  de: {
    fastest: "schnellste-{d}-strecken", hardest: "haerteste-{d}-strecken", flattest: "flachste-{d}-radstrecken", hilliest: "{d}-radstrecken-mit-den-meisten-hoehenmetern",
    hottest: "heisseste-{d}-rennen", coolest: "kuehlste-{d}-rennen", warmwater: "{d}-waermstes-wasser", coldwater: "{d}-kaeltestes-wasser", windiest: "windigste-{d}-rennen",
  },
  fr: {
    fastest: "parcours-{d}-les-plus-rapides", hardest: "parcours-{d}-les-plus-durs", flattest: "parcours-velo-{d}-les-plus-plats", hilliest: "parcours-velo-{d}-avec-le-plus-de-denivele",
    hottest: "{d}-les-plus-chauds", coolest: "{d}-les-plus-frais", warmwater: "{d}-eau-la-plus-chaude", coldwater: "{d}-eau-la-plus-froide", windiest: "{d}-les-plus-ventes",
  },
  es: {
    fastest: "{d}-mas-rapidos", hardest: "{d}-mas-duros", flattest: "{d}-ciclismo-mas-llano", hilliest: "{d}-ciclismo-con-mas-desnivel",
    hottest: "{d}-mas-calurosos", coolest: "{d}-mas-frescos", warmwater: "{d}-agua-mas-caliente", coldwater: "{d}-agua-mas-fria", windiest: "{d}-mas-ventosos",
  },
};
const SWIM_SLUG: Record<HubLang, Record<Water, string>> = {
  en: { mare: "sea-swim", lago: "lake-swim", fiume: "river-swim" },
  it: { mare: "nuoto-in-mare", lago: "nuoto-in-lago", fiume: "nuoto-in-fiume" },
  de: { mare: "schwimmen-im-meer", lago: "schwimmen-im-see", fiume: "schwimmen-im-fluss" },
  fr: { mare: "natation-en-mer", lago: "natation-en-lac", fiume: "natation-en-riviere" },
  es: { mare: "natacion-en-mar", lago: "natacion-en-lago", fiume: "natacion-en-rio" },
};
export function hubSlug(h: Hub, l: HubLang): string {
  if (h.kind === "country") return (h.country as Country)[l].slug;
  if (h.kind === "continent") return CONT[h.cont as Cont][l].slug;
  if (h.kind === "month") return monthSlug(h.month as number, l);
  if (h.kind === "distance") return DIST_SLUG[l][h.dist as Dist];
  if (h.kind === "swim") return SWIM_SLUG[l][h.water as Water];
  return RANK_SLUG[l][h.rank as RankKey].replace("{d}", D_SLUG[h.dist as Dist]);
}
export const hubHref = (h: Hub, l: HubLang) => hubPath(l, hubSlug(h, l));
/** Hub dallo slug, in qualunque lingua degli hub (serve per i redirect tra lingue). */
export function findHub(hubs: Hub[], slug: string): Hub | null {
  return hubs.find((h) => HUB_LANGS.some((l) => hubSlug(h, l) === slug)) ?? null;
}
export const loadHubs = (lang: Lang): Promise<{ races: HubRace[]; hubs: Hub[] }> => hourly(`hubs:${lang}`, async () => {
  const races = await loadHubRaces(lang);
  return { races, hubs: buildHubs(races) };
}, (v) => v.hubs.length > 0 && v.races.some((x) => x.lat != null));
/**
 * Collegamenti per il footer: solo gli hub che si ricavano dall'elenco gare (paese, mese,
 * distanza, Speed Index, dislivello), così il footer non legge altro dal database.
 */
export const footerHubs = (lang: Lang): Promise<{ href: string; label: string; short: string; kind: HubKind; n: number; rank?: RankKey }[]> => hourly(`foot:${hubLang(lang)}`, async () => {
  const l = hubLang(lang);
  const hubs = buildHubs(enrich(await racesMemo(l), l));
  return hubs.map((h) => ({ href: hubHref(h, l), label: hubLabel(h, l), short: h.kind === "month" ? cap(MONTH[l][(h.month as number) - 1]) : hubLabel(h, l), kind: h.kind, n: h.races.length, rank: h.rank }));
}, (v) => v.length > 0);
/** Indirizzi di tutte le pagine hub di una lingua (indice compreso): da aggiungere alla sitemap. */
export async function listHubPaths(lang: HubLang): Promise<string[]> {
  const { hubs } = await loadHubs(lang);
  return hubs.length ? [hubsPath(lang), ...hubs.map((h) => hubHref(h, lang))] : [];
}

// ---------------------------------------------------------------- numeri e date
const nf = (v: number, l: HubLang, d = 0) => v.toLocaleString(LOCALE[l], { minimumFractionDigits: d, maximumFractionDigits: d });
export const fmtIdx = (v: number | null, l: HubLang) => (v == null ? "–" : nf(v, l, 1));
export const fmtM = (v: number | null, l: HubLang) => (v == null ? "–" : `${nf(v, l)} m`);
export const fmtC = (v: number | null, l: HubLang) => (v == null ? "–" : `${nf(v, l, 1)} °C`);
export const fmtKmh = (v: number | null, l: HubLang) => (v == null ? "–" : `${nf(v, l)} km/h`);
/** Nei testi inglesi anche piedi e Fahrenheit: una parte grande dei lettori è negli Stati Uniti. */
const longM = (v: number, l: HubLang) => (l === "en" ? `${nf(v, l)} m (${nf(Math.round(v * 3.28084), l)} ft)` : `${nf(v, l)} m`);
const longC = (v: number, l: HubLang) => (l === "en" ? `${nf(v, l, 1)} °C (${nf(Math.round(v * 1.8 + 32), l)} °F)` : `${nf(v, l, 1)} °C`);
const longKmh = (v: number, l: HubLang) => (l === "en" ? `${nf(v, l)} km/h (${nf(Math.round(v / 1.609), l)} mph)` : `${nf(v, l)} km/h`);
export const fmtMetric = (v: number | null, m: Metric, l: HubLang) => (m === "idx" ? fmtIdx(v, l) : m === "dplus" ? fmtM(v, l) : m === "wind" ? fmtKmh(v, l) : fmtC(v, l));
const longMetric = (v: number, m: Metric, l: HubLang) => (m === "idx" ? nf(v, l, 1) : m === "dplus" ? longM(v, l) : m === "wind" ? longKmh(v, l) : longC(v, l));
export const fmtDay = (d: string | null, l: HubLang, year = true) =>
  d ? new Date(`${d}T12:00:00Z`).toLocaleDateString(LOCALE[l], { day: "numeric", month: "long", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" }) : "–";
export const fmtDayShort = (d: string | null, l: HubLang) =>
  d ? new Date(`${d}T12:00:00Z`).toLocaleDateString(LOCALE[l], { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "–";

/** Anno della stagione di un gruppo di gare: quello più frequente tra le gare ancora da correre (servono almeno HUB_MIN date). */
export function hubYear(races: HubRace[]): string {
  const ys = new Map<string, number>();
  for (const x of races) if (x.upcoming && x.r.race_date) ys.set(x.r.race_date.slice(0, 4), (ys.get(x.r.race_date.slice(0, 4)) ?? 0) + 1);
  const top = [...ys].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return [...ys.values()].reduce((a, b) => a + b, 0) >= HUB_MIN && top ? top[0] : "";
}

// ---------------------------------------------------------------- testi
/** Riempie i segnaposto e ripulisce gli spazi lasciati da quelli vuoti (in francese lo spazio prima dei due punti resta). */
const fill = (s: string, v: Record<string, string | number>) => {
  const out = s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? "")).replace(/\s{2,}/g, " ").replace(/\s+([,.])/g, "$1").trim();
  return / [:;]/.test(s) ? out : out.replace(/\s+:/g, ":");
};
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
type RankTxt = { label: string; h1a: string; h1b: string; by: string; lead: string };
export type Txt = {
  brand: string; kicker: string; home: string;
  idxTitle: string; idxH1a: string; idxH1b: string; idxLead: string; idxDesc: string;
  D: Record<Dist, string>; legs: Record<Dist, string>; bikeKm: Record<Dist, string>;
  placeTitle: string; placeTitleNoY: string; placeH1a: string; placeLead: string;
  monthTitle: string; monthH1a: string; monthLead: string;
  distTitle: Record<Dist, string>; distH1: Record<Dist, [string, string]>; distLead: string;
  swimTitle: string; swimH1a: string; swimIn: Record<Water, string>; swimLabel: Record<Water, string>; swimLead: string;
  rank: Record<RankKey, RankTxt>; rankTitle: string; rankTitleEasy: string;
  splitFull: string; splitHalf: string; and: string;
  next2: string; next1: string; past1: string; past: string; pastAll: string;
  speed: string; bike: string; bikeAmong: Record<Dist, string>; temp: string; swims: string; swimParts: Record<Water, string>;
  top: string; top2: string;
  col: { n: string; race: string; date: string; where: string; dist: string; swim: string; bike: string; run: string; idx: string; air: string; water: string; wind: string };
  water: Record<Water, string>; runFlat: string; runHilly: string; full: string; half: string; raced: string;
  kpiRaces: string; kpiFull: string; kpiHalf: string; kpiCountries: string; kpiNext: string;
  tableH: string; tableNote: string; rankNote: Record<Metric, string>;
  moreH: string; grp: Record<HubKind, string>; inLabel: string; allRaces: string; tools: string; cal: string; map: string; calc: string;
  coachH: string; coachP: string; coachCta: string; browse: string; relHubs: string;
};
const EN: Txt = {
  brand: "24/7 Coach", kicker: "Race finder · independent guide", home: "Home",
  idxTitle: "IRONMAN and 70.3 races by country, month and course: browse the {year} calendar", idxH1a: "Find your race", idxH1b: "by country, month and course",
  idxLead: "{n} IRONMAN and IRONMAN 70.3 races in {nc} countries, sorted the way athletes actually search: where, when, how far and how hard. Every list is built from the course and results data behind each race guide.",
  idxDesc: "Browse {n} IRONMAN and 70.3 races by country, continent, month and distance, or by course: fastest, flattest, hottest, coldest water. Independent guide with data on every race.",
  D: { full: "IRONMAN", half: "IRONMAN 70.3" }, legs: { full: "3.8 km swim, 180 km bike, 42.2 km run", half: "1.9 km swim, 90 km bike, 21.1 km run" }, bikeKm: { full: "180", half: "90" },
  placeTitle: "IRONMAN and 70.3 races {in}: {year} calendar, dates and courses", placeTitleNoY: "IRONMAN and 70.3 races {in}: calendar, dates and courses", placeH1a: "IRONMAN races",
  placeLead: "The catalogue lists {n} IRONMAN-branded races {in}: {split}.",
  monthTitle: "IRONMAN and 70.3 races {in} {year}: dates, places and courses", monthH1a: "IRONMAN races",
  monthLead: "{n} IRONMAN-branded races are held {in}: {split}, across {nc} countries.",
  distTitle: { full: "Full-distance IRONMAN races {year}: the complete calendar with course data", half: "IRONMAN 70.3 races {year}: the complete calendar with course data" },
  distH1: { full: ["Full-distance", "IRONMAN races"], half: ["IRONMAN 70.3", "races"] },
  distLead: "The catalogue lists {n} {D} races ({legs}) across {nc} countries.",
  swimTitle: "IRONMAN and 70.3 races with a {water}: full list with course data", swimH1a: "IRONMAN races with a",
  swimIn: { mare: "in the sea", lago: "in a lake", fiume: "in a river" }, swimLabel: { mare: "sea swim", lago: "lake swim", fiume: "river swim" },
  swimLead: "{n} IRONMAN-branded races swim {water}: {split}.",
  rankTitle: "{label}: top {n} {by}", rankTitleEasy: "Fastest and easiest {D} courses: top {n} by 247 Speed Index",
  rank: {
    fastest: { label: "Fastest {D} courses", h1a: "The fastest and easiest", h1b: "{D} courses", by: "by 247 Speed Index",
      lead: "These are the {n} fastest {D} courses out of the {tot} that have a 247 Speed Index. The index is 100 for the average course over the distance and each point above it is worth about one percent of finish time. It comes from athletes who raced more than one course, so it measures the course and its usual conditions, not who showed up. If the question is which {D} is the easiest on the clock, this is the list." },
    hardest: { label: "Hardest {D} courses", h1a: "The hardest, slowest", h1b: "{D} courses", by: "by 247 Speed Index",
      lead: "These are the {n} slowest {D} courses out of the {tot} that have a 247 Speed Index: the ones where the same athletes take longest to finish. The index is 100 for the average course over the distance and each point below it costs about one percent of finish time. Climbing, heat and wind all end up in the number." },
    flattest: { label: "Flattest {D} bike courses", h1a: "The flattest", h1b: "{D} bike courses", by: "by elevation gain",
      lead: "The {n} {D} bike courses with the least climbing, out of {tot} with a known elevation figure. The number is the total elevation gain over the {km} km bike leg." },
    hilliest: { label: "Hilliest {D} bike courses", h1a: "The hilliest", h1b: "{D} bike courses", by: "by elevation gain",
      lead: "The {n} {D} bike courses with the most climbing, out of {tot} with a known elevation figure. The number is the total elevation gain over the {km} km bike leg." },
    hottest: { label: "Hottest {D} races", h1a: "The hottest", h1b: "{D} races", by: "by race-day temperature",
      lead: "The {n} {D} races with the highest race-day temperatures, out of {tot}. The figure is the average daily high on the race date over the last ten years (ERA5 reanalysis, Open-Meteo): a climate normal, not a forecast." },
    coolest: { label: "Coolest {D} races", h1a: "The coolest", h1b: "{D} races", by: "by race-day temperature",
      lead: "The {n} {D} races with the lowest race-day temperatures, out of {tot}. The figure is the average daily high on the race date over the last ten years (ERA5 reanalysis, Open-Meteo): a climate normal, not a forecast." },
    warmwater: { label: "{D} races with the warmest water", h1a: "{D} races with", h1b: "the warmest water", by: "by sea temperature",
      lead: "The {n} {D} sea swims with the warmest water, out of {tot} races with a sea-temperature record. The figure is the average sea surface temperature around the race date in recent years (Open-Meteo Marine). Under IRONMAN age-group rules wetsuits are allowed up to 24.5 °C, so the warmest swims here are often raced without one: the official call is made on race morning." },
    coldwater: { label: "{D} races with the coldest water", h1a: "{D} races with", h1b: "the coldest water", by: "by sea temperature",
      lead: "The {n} {D} sea swims with the coldest water, out of {tot} races with a sea-temperature record. The figure is the average sea surface temperature around the race date in recent years (Open-Meteo Marine). All of them sit well inside the wetsuit range for age-group athletes (up to 24.5 °C under IRONMAN rules)." },
    windiest: { label: "Windiest {D} races", h1a: "The windiest", h1b: "{D} races", by: "by race-day wind",
      lead: "The {n} {D} races with the strongest typical wind, out of {tot}. The figure is the average wind speed on the race date over the last ten years (ERA5 reanalysis, Open-Meteo)." },
  },
  splitFull: "{n} over the full distance", splitHalf: "{n} IRONMAN 70.3", and: "and",
  next2: "Next up is {a} on {da}; the last one on the calendar is {b} on {db}.", next1: "The next one is {a} on {da}.",
  past1: "One of them has already been raced this season: the next edition is added as soon as the organiser confirms the date.",
  past: "{p} of them have already been raced this season: the next edition is added as soon as the organiser confirms the date.", pastAll: "All of them have already been raced this season: the next editions are added as soon as the organisers confirm the dates.",
  speed: "{among}, the fastest course on the 247 Speed Index (100 is the average course) is {a} at {va} and the slowest is {b} at {vb}.",
  bike: "{among}, the flattest bike course is {a} with {va} of climbing and the hilliest is {b} with {vb}.", bikeAmong: { full: "Over the full distance", half: "Among the 70.3 races" },
  temp: "Typical race-day highs run from {va} at {a} to {vb} at {b}.", swims: "The swim is {parts}.", swimParts: { mare: "in the sea for {n}", lago: "in a lake for {n}", fiume: "in a river for {n}" },
  top: "Top of the list is {a} at {va}; number {n} is {b} at {vb}.", top2: "Top of the list is {a} at {va}.",
  col: { n: "#", race: "Race", date: "Date", where: "Where", dist: "Distance", swim: "Swim", bike: "Bike climbing", run: "Run", idx: "247 Speed Index", air: "Race-day high", water: "Sea temp.", wind: "Wind" },
  water: { mare: "Sea", lago: "Lake", fiume: "River" }, runFlat: "Flat", runHilly: "Hilly", full: "Full", half: "70.3", raced: "raced",
  kpiRaces: "races", kpiFull: "full distance", kpiHalf: "IRONMAN 70.3", kpiCountries: "countries", kpiNext: "next race",
  tableH: "The races, one by one", tableNote: "Dates as published by the organisers. 247 Speed Index: 100 is the average course over the distance, higher is faster. Race-day high and sea temperature are historical averages on the race date, not forecasts. A dash means the figure is not available yet.",
  rankNote: {
    idx: "How the 247 Speed Index is calculated: for athletes who finished more than one race we compare their own times across courses (full distance from 2017, 70.3 from 2022), so the index reflects the course and its usual race-day conditions rather than the strength of the field. Editions with a shortened or cancelled leg are left out, and races without enough results have no index.", dplus: "Elevation figures come from the course data of each race guide.",
    tmax: "Source: Open-Meteo Historical Weather API (ERA5), ten-year average around the race date.", water: "Source: Open-Meteo Marine API, recent-year average around the race date. Lake and river swims have no record here.",
    wind: "Source: Open-Meteo Historical Weather API (ERA5), ten-year average around the race date.",
  },
  moreH: "Keep browsing", grp: { country: "IRONMAN races by country", continent: "By continent", month: "IRONMAN races by month", distance: "By distance", swim: "By type of swim", rank: "Course rankings" },
  inLabel: "Races {in}", allRaces: "All races in date order", tools: "Tools", cal: "Season calendar and 247 Speed Index", map: "World map of the races", calc: "Performance calculator",
  coachH: "Picked one? Train for that course", coachP: "24/7 Coach builds your weeks on the race you choose: its climbs, its heat, its date.", coachCta: "See how the coach works", browse: "Browse", relHubs: "This race in the lists",
};
const IT: Txt = {
  brand: "24/7 Coach", kicker: "Trova la gara · guida indipendente", home: "Home",
  idxTitle: "Gare IRONMAN e 70.3 per paese, mese e percorso: sfoglia il calendario {year}", idxH1a: "Trova la tua gara", idxH1b: "per paese, mese e percorso",
  idxLead: "{n} gare IRONMAN e IRONMAN 70.3 in {nc} paesi, ordinate come le cerca chi deve scegliere: dove, quando, quanto lunga e quanto dura. Ogni elenco nasce dai dati di percorso e dai risultati che stanno dietro alle schede gara.",
  idxDesc: "Sfoglia {n} gare IRONMAN e 70.3 per paese, continente, mese e distanza, oppure per percorso: più veloci, più piatte, più calde, acqua più fredda. Guida indipendente con i dati di ogni gara.",
  D: { full: "IRONMAN", half: "IRONMAN 70.3" }, legs: { full: "3,8 km a nuoto, 180 km in bici, 42,2 km di corsa", half: "1,9 km a nuoto, 90 km in bici, 21,1 km di corsa" }, bikeKm: { full: "180", half: "90" },
  placeTitle: "Gare IRONMAN e 70.3 {in}: calendario {year}, date e percorsi", placeTitleNoY: "Gare IRONMAN e 70.3 {in}: calendario, date e percorsi", placeH1a: "Gare IRONMAN",
  placeLead: "In catalogo ci sono {n} gare a marchio IRONMAN {in}: {split}.",
  monthTitle: "Gare IRONMAN e 70.3 {in} {year}: date, sedi e percorsi", monthH1a: "Gare IRONMAN",
  monthLead: "Le gare a marchio IRONMAN che si corrono {in} sono {n}: {split}, in {nc} paesi.",
  distTitle: { full: "Gare IRONMAN distanza full {year}: il calendario completo con i dati dei percorsi", half: "Gare IRONMAN 70.3 {year}: il calendario completo con i dati dei percorsi" },
  distH1: { full: ["Gare IRONMAN", "distanza full"], half: ["Gare", "IRONMAN 70.3"] },
  distLead: "In catalogo ci sono {n} gare {D} ({legs}) in {nc} paesi.",
  swimTitle: "Gare IRONMAN e 70.3 con {water}: elenco completo con i dati dei percorsi", swimH1a: "Gare IRONMAN con",
  swimIn: { mare: "in mare", lago: "in lago", fiume: "in fiume" }, swimLabel: { mare: "nuoto in mare", lago: "nuoto in lago", fiume: "nuoto in fiume" },
  swimLead: "Le gare a marchio IRONMAN con il nuoto {water} sono {n}: {split}.",
  rankTitle: "{label}: i primi {n} {by}", rankTitleEasy: "Percorsi {D} più veloci e più facili: i primi {n} per 247 Speed Index",
  rank: {
    fastest: { label: "Percorsi {D} più veloci", h1a: "I percorsi {D}", h1b: "più veloci e più facili", by: "per 247 Speed Index",
      lead: "Questi sono i {n} percorsi {D} più veloci tra i {tot} che hanno un 247 Speed Index. L'indice vale 100 per il percorso medio della distanza e ogni punto in più vale circa l'uno per cento del tempo finale. Nasce dal confronto degli stessi atleti su percorsi diversi, quindi misura il percorso e le sue condizioni abituali, non chi si è presentato al via. Se la domanda è qual è l'{D} più facile per il cronometro, la risposta è in questo elenco." },
    hardest: { label: "Percorsi {D} più duri", h1a: "I percorsi {D}", h1b: "più duri e lenti", by: "per 247 Speed Index",
      lead: "Questi sono i {n} percorsi {D} più lenti tra i {tot} che hanno un 247 Speed Index: quelli dove gli stessi atleti ci mettono di più ad arrivare. L'indice vale 100 per il percorso medio della distanza e ogni punto in meno costa circa l'uno per cento del tempo finale. Dentro il numero finiscono dislivello, caldo e vento." },
    flattest: { label: "Percorsi bici {D} più piatti", h1a: "I percorsi bici {D}", h1b: "più piatti", by: "per dislivello",
      lead: "I {n} percorsi bici {D} con meno dislivello, tra i {tot} di cui conosciamo il dato. Il numero è il dislivello positivo totale sui {km} km della frazione." },
    hilliest: { label: "Percorsi bici {D} con più dislivello", h1a: "I percorsi bici {D}", h1b: "con più dislivello", by: "per dislivello",
      lead: "I {n} percorsi bici {D} con più dislivello, tra i {tot} di cui conosciamo il dato. Il numero è il dislivello positivo totale sui {km} km della frazione." },
    hottest: { label: "Gare {D} più calde", h1a: "Le gare {D}", h1b: "più calde", by: "per temperatura del giorno di gara",
      lead: "Le {n} gare {D} con le temperature più alte nel giorno di gara, su {tot}. Il dato è la media delle massime nella data della gara negli ultimi dieci anni (rianalisi ERA5, Open-Meteo): una media climatica, non una previsione." },
    coolest: { label: "Gare {D} più fresche", h1a: "Le gare {D}", h1b: "più fresche", by: "per temperatura del giorno di gara",
      lead: "Le {n} gare {D} con le temperature più basse nel giorno di gara, su {tot}. Il dato è la media delle massime nella data della gara negli ultimi dieci anni (rianalisi ERA5, Open-Meteo): una media climatica, non una previsione." },
    warmwater: { label: "Gare {D} con l'acqua più calda", h1a: "Le gare {D}", h1b: "con l'acqua più calda", by: "per temperatura del mare",
      lead: "Le {n} gare {D} con il mare più caldo, tra le {tot} di cui abbiamo la temperatura. Il dato è la media della temperatura superficiale del mare attorno alla data di gara negli ultimi anni (Open-Meteo Marine). Per gli age group il regolamento IRONMAN ammette la muta fino a 24,5 °C: qui le più calde si nuotano spesso senza, e la decisione ufficiale arriva la mattina della gara." },
    coldwater: { label: "Gare {D} con l'acqua più fredda", h1a: "Le gare {D}", h1b: "con l'acqua più fredda", by: "per temperatura del mare",
      lead: "Le {n} gare {D} con il mare più freddo, tra le {tot} di cui abbiamo la temperatura. Il dato è la media della temperatura superficiale del mare attorno alla data di gara negli ultimi anni (Open-Meteo Marine). Sono tutte ben dentro la soglia della muta per gli age group (fino a 24,5 °C per il regolamento IRONMAN)." },
    windiest: { label: "Gare {D} più ventose", h1a: "Le gare {D}", h1b: "più ventose", by: "per vento nel giorno di gara",
      lead: "Le {n} gare {D} con il vento tipico più forte, su {tot}. Il dato è la media della velocità del vento nella data della gara negli ultimi dieci anni (rianalisi ERA5, Open-Meteo)." },
  },
  splitFull: "{n} sulla distanza full", splitHalf: "{n} IRONMAN 70.3", and: "e",
  next2: "La prossima è {a}, il {da}; l'ultima in calendario è {b}, il {db}.", next1: "La prossima è {a}, il {da}.",
  past1: "Una si è già corsa in questa stagione: la prossima edizione entra in elenco appena l'organizzatore conferma la data.",
  past: "{p} si sono già corse in questa stagione: la prossima edizione entra in elenco appena l'organizzatore conferma la data.", pastAll: "Si sono già corse tutte in questa stagione: le prossime edizioni entrano in elenco appena gli organizzatori confermano le date.",
  speed: "{among}, il percorso più veloce per il 247 Speed Index (100 è il percorso medio) è {a} con {va}, il più lento {b} con {vb}.",
  bike: "{among}, il percorso bici più piatto è {a} con {va} di dislivello, quello con più salita è {b} con {vb}.", bikeAmong: { full: "Sulla distanza full", half: "Tra i 70.3" },
  temp: "Le massime tipiche del giorno di gara vanno da {va} a {a} fino a {vb} a {b}.", swims: "Si nuota {parts}.", swimParts: { mare: "in mare in {n}", lago: "in lago in {n}", fiume: "in fiume in {n}" },
  top: "In testa c'è {a} con {va}; al numero {n} c'è {b} con {vb}.", top2: "In testa c'è {a} con {va}.",
  col: { n: "#", race: "Gara", date: "Data", where: "Dove", dist: "Distanza", swim: "Nuoto", bike: "Dislivello bici", run: "Corsa", idx: "247 Speed Index", air: "Massima tipica", water: "Mare", wind: "Vento" },
  water: { mare: "Mare", lago: "Lago", fiume: "Fiume" }, runFlat: "Piatta", runHilly: "Mossa", full: "Full", half: "70.3", raced: "già corsa",
  kpiRaces: "gare", kpiFull: "distanza full", kpiHalf: "IRONMAN 70.3", kpiCountries: "paesi", kpiNext: "prossima gara",
  tableH: "Le gare, una per una", tableNote: "Date come pubblicate dagli organizzatori. 247 Speed Index: 100 è il percorso medio della distanza, più alto vuol dire più veloce. Massima tipica e temperatura del mare sono medie storiche nella data di gara, non previsioni. Il trattino indica un dato non ancora disponibile.",
  rankNote: {
    idx: "Come si calcola il 247 Speed Index: per gli atleti che hanno finito più di una gara confrontiamo i loro stessi tempi su percorsi diversi (distanza full dal 2017, 70.3 dal 2022), così l'indice misura il percorso e le sue condizioni abituali, non il livello di chi era al via. Le edizioni con una frazione accorciata o annullata restano fuori; le gare senza abbastanza risultati non hanno indice.", dplus: "I dislivelli vengono dai dati di percorso di ogni scheda gara.",
    tmax: "Fonte: Open-Meteo Historical Weather API (ERA5), media di dieci anni attorno alla data di gara.", water: "Fonte: Open-Meteo Marine API, media degli ultimi anni attorno alla data di gara. Per i nuoti in lago e in fiume qui non c'è il dato.",
    wind: "Fonte: Open-Meteo Historical Weather API (ERA5), media di dieci anni attorno alla data di gara.",
  },
  moreH: "Continua a sfogliare", grp: { country: "Gare IRONMAN per paese", continent: "Per continente", month: "Gare IRONMAN per mese", distance: "Per distanza", swim: "Per tipo di nuoto", rank: "Classifiche dei percorsi" },
  inLabel: "Gare {in}", allRaces: "Tutte le gare in ordine di data", tools: "Strumenti", cal: "Calendario della stagione e 247 Speed Index", map: "Mappa mondiale delle gare", calc: "Calcolatore di performance",
  coachH: "Scelta la gara? Allenati per quel percorso", coachP: "24/7 Coach costruisce le tue settimane sulla gara che scegli: le sue salite, il suo caldo, la sua data.", coachCta: "Guarda come lavora il coach", browse: "Sfoglia", relHubs: "Questa gara negli elenchi",
};
export const HUB_TXT: Record<HubLang, Txt> = { en: EN, it: IT, de: DE, fr: FR, es: ES };

export type HubCopy = { label: string; title: string; h1a: string; h1b: string; desc: string; intro: string[]; note: string | null };
const countries = (races: HubRace[]) => new Set(races.map((x) => x.c?.cc ?? x.r.country).filter(Boolean)).size;
function split(races: HubRace[], x: Txt): string {
  const f = races.filter((r) => r.r.distance === "full").length, h = races.length - f;
  return [f ? fill(x.splitFull, { n: f }) : "", h ? fill(x.splitHalf, { n: h }) : ""].filter(Boolean).join(` ${x.and} `);
}
/** Etichetta corta dell'hub, usata come testo dei link. */
export function hubLabel(h: Hub, l: HubLang): string {
  const x = HUB_TXT[l];
  if (h.kind === "country") return fill(x.inLabel, { in: (h.country as Country)[l].in });
  if (h.kind === "continent") return fill(x.inLabel, { in: CONT[h.cont as Cont][l].in });
  if (h.kind === "month") return fill(x.inLabel, { in: inMonth(h.month as number, l) });
  if (h.kind === "distance") return x.distH1[h.dist as Dist].join(" ");
  if (h.kind === "swim") return `${x.swimH1a} ${x.swimLabel[h.water as Water]}`;
  return fill(x.rank[h.rank as RankKey].label, { D: x.D[h.dist as Dist] });
}

/** Titolo, H1 e testo introduttivo di un hub, scritti dai dati delle sue gare. */
export function hubCopy(h: Hub, l: HubLang): HubCopy {
  const x = HUB_TXT[l], rs = h.races, n = rs.length, year = hubYear(rs), nc = countries(rs);
  const up = rs.filter((r) => r.upcoming).sort((a, b) => (a.r.race_date as string).localeCompare(b.r.race_date as string));
  let title = "", h1a = "", h1b = "", lead = "", note: string | null = null;
  if (h.kind === "country" || h.kind === "continent") {
    const inn = h.kind === "country" ? (h.country as Country)[l].in : CONT[h.cont as Cont][l].in;
    title = fill(year ? x.placeTitle : x.placeTitleNoY, { in: inn, year }); h1a = x.placeH1a; h1b = inn;
    lead = fill(x.placeLead, { n, in: inn, split: split(rs, x) });
  } else if (h.kind === "month") {
    const inn = inMonth(h.month as number, l);
    title = fill(x.monthTitle, { in: inn, year }); h1a = x.monthH1a; h1b = [inn, year].filter(Boolean).join(" ");
    lead = fill(x.monthLead, { n, in: inn, split: split(rs, x), nc });
  } else if (h.kind === "distance") {
    const d = h.dist as Dist;
    title = fill(x.distTitle[d], { year }); [h1a, h1b] = x.distH1[d];
    lead = fill(x.distLead, { n, D: x.D[d], legs: x.legs[d], nc });
  } else if (h.kind === "swim") {
    const w = h.water as Water;
    title = fill(x.swimTitle, { water: x.swimLabel[w] }); h1a = x.swimH1a; h1b = x.swimLabel[w];
    lead = fill(x.swimLead, { n, water: x.swimIn[w], split: split(rs, x) });
  } else {
    const k = x.rank[h.rank as RankKey], d = h.dist as Dist, v = { D: x.D[d], n, tot: h.pool ?? n, km: x.bikeKm[d] };
    title = h.rank === "fastest" ? fill(x.rankTitleEasy, v) : fill(x.rankTitle, { label: fill(k.label, v), n, by: k.by }); h1a = fill(k.h1a, v); h1b = fill(k.h1b, v);
    lead = fill(k.lead, v); note = x.rankNote[h.metric as Metric];
  }
  const p1: string[] = [cap(lead)], p2: string[] = [];
  if (h.kind === "rank") {
    const m = h.metric as Metric, a = rs[0], b = rs[n - 1];
    p1.push(fill(n > 1 ? x.top : x.top2, { a: a.title, va: longMetric(metricOf(a, m) as number, m, l), b: b.title, vb: longMetric(metricOf(b, m) as number, m, l), n }));
  } else {
    if (up.length >= 2) p1.push(fill(x.next2, { a: up[0].title, da: fmtDay(up[0].r.race_date, l), b: up[up.length - 1].title, db: fmtDay(up[up.length - 1].r.race_date, l) }));
    else if (up.length === 1) p1.push(fill(x.next1, { a: up[0].title, da: fmtDay(up[0].r.race_date, l) }));
    if (!up.length) p1.push(x.pastAll); else if (up.length < n) p1.push(n - up.length === 1 ? x.past1 : fill(x.past, { p: n - up.length }));
  }
  const ext = (list: HubRace[], m: Metric): [HubRace, HubRace] | null => {
    const s = list.filter((r) => metricOf(r, m) != null).sort((a, b) => (metricOf(a, m) as number) - (metricOf(b, m) as number));
    return s.length >= 2 && metricOf(s[0], m) !== metricOf(s[s.length - 1], m) ? [s[0], s[s.length - 1]] : null;
  };
  // l'indice è relativo alla distanza: full e 70.3 non si confrontano tra loro
  if (h.metric !== "idx") for (const d of ["full", "half"] as Dist[]) {
    const e = ext(rs.filter((r) => r.r.distance === d), "idx");
    if (e) p2.push(fill(x.speed, { among: x.bikeAmong[d], a: e[1].title, va: fmtIdx(e[1].idx, l), b: e[0].title, vb: fmtIdx(e[0].idx, l) }));
  }
  if (h.metric !== "dplus") for (const d of ["full", "half"] as Dist[]) {
    const e = ext(rs.filter((r) => r.r.distance === d), "dplus");
    if (e) p2.push(fill(x.bike, { among: x.bikeAmong[d], a: e[0].title, va: longM(e[0].r.bike_dplus_m as number, l), b: e[1].title, vb: longM(e[1].r.bike_dplus_m as number, l) }));
  }
  if (h.metric !== "tmax") { const e = ext(rs, "tmax"); if (e) p2.push(fill(x.temp, { a: e[0].title, va: longC(e[0].tmax as number, l), b: e[1].title, vb: longC(e[1].tmax as number, l) })); }
  if (h.kind !== "swim") {
    const parts = WATERS.map((w) => [w, rs.filter((r) => r.r.water_type === w).length] as const).filter(([, c]) => c > 0);
    if (parts.length > 1) p2.push(fill(x.swims, { parts: parts.map(([w, c]) => fill(x.swimParts[w], { n: c })).join(", ") }));
  }
  const intro = [p1.join(" "), p2.join(" ")].filter(Boolean);
  const desc = intro.join(" ");
  return { label: hubLabel(h, l), title, h1a, h1b, desc: desc.length > 158 ? `${desc.slice(0, 155).replace(/\s+\S*$/, "")}…` : desc, intro, note };
}

// ---------------------------------------------------------------- collegamenti attorno a una gara
const R = 6371;
const rad = (d: number) => (d * Math.PI) / 180;
export function distKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
export type Related = { near: { x: HubRace; km: number }[]; month: HubRace[]; course: HubRace[] };
/**
 * Tre elenchi attorno a una gara, senza ripetizioni: le più vicine sulla mappa, quelle
 * dello stesso mese, quelle con il percorso più simile (stessa distanza; dislivello bici,
 * 247 Speed Index, tipo di nuoto e di corsa). Le gare in `skip` sono già mostrate altrove.
 */
export function relatedFor(raceId: string, all: HubRace[], skip: Set<string> = new Set(), max = 5): Related {
  const me = all.find((x) => x.r.id === raceId);
  if (!me) return { near: [], month: [], course: [] };
  const used = new Set<string>([raceId, ...skip]);
  const take = <T,>(list: T[], id: (t: T) => string): T[] => { const out = list.filter((t) => !used.has(id(t))).slice(0, max); out.forEach((t) => used.add(id(t))); return out; };
  const near = me.lat != null && me.lon != null
    ? take(all.filter((x) => x.lat != null && x.lon != null && x.r.id !== raceId).map((x) => ({ x, km: distKm({ lat: me.lat as number, lon: me.lon as number }, { lat: x.lat as number, lon: x.lon as number }) })).filter((y) => y.km <= 1500).sort((a, b) => a.km - b.km), (y) => y.x.r.id)
    : [];
  const month = me.month ? take(all.filter((x) => x.month === me.month).sort((a, b) => Number(b.r.distance === me.r.distance) - Number(a.r.distance === me.r.distance) || (a.r.race_date ?? "").localeCompare(b.r.race_date ?? "")), (x) => x.r.id) : [];
  const same = all.filter((x) => x.r.distance === me.r.distance);
  const dMax = me.r.distance === "full" ? 2500 : 1300;
  const score = (x: HubRace) =>
    (me.r.bike_dplus_m != null && x.r.bike_dplus_m != null ? Math.abs(me.r.bike_dplus_m - x.r.bike_dplus_m) / dMax * 10 : 4)
    + (me.idx != null && x.idx != null ? Math.abs(me.idx - x.idx) : 3)
    + (me.r.run_flat === x.r.run_flat ? 0 : 1.5) + (me.r.water_type === x.r.water_type ? 0 : 1);
  const course = me.r.bike_dplus_m != null || me.idx != null ? take(same.slice().sort((a, b) => score(a) - score(b)), (x) => x.r.id) : [];
  return { near, month, course };
}
/** Gli hub in cui compare una gara (paese, continente, mese, distanza, nuoto, classifiche), come collegamenti. */
export function hubsOfRace(raceId: string, hubs: Hub[], l: HubLang): { href: string; label: string }[] {
  return hubs.filter((h) => h.races.some((x) => x.r.id === raceId)).map((h) => ({ href: hubHref(h, l), label: hubLabel(h, l) }));
}
export { MONTH };
