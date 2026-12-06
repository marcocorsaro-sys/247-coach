// ============================================================================
// Redazione del magazine: le gare appena corse lette dall'archivio risultati.
// Un "racconto" (recap) non è un testo salvato: si compone dai dati dell'edizione
// (podio, numeri della giornata, confronto con gli anni prima) più i post
// Instagram incorporati, che restano su Instagram.
// ============================================================================
import { createPublicClient } from "@/lib/supabase/public";
import { EDITIONS, editionLabel, getEditionResults, hms, type Edition, type RankRow } from "./athletes";
import { edStats } from "./career";
import { raceStatsFor } from "./raceStats";
import type { Lang } from "@/lib/i18n/config";

export const RECAP_PREFIX = "recap-";
export const recapPath = (lang: Lang | string, id: string) => `/${lang}/magazine/${RECAP_PREFIX}${id}`;
const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (d: string) => Math.round((Date.parse(`${today()}T00:00:00Z`) - Date.parse(`${d}T00:00:00Z`)) / 86400000);

/** Edizioni già corse, dalla più recente; quelle con meno di 50 arrivati restano fuori. */
export function recentEditions(maxDays = 75, limit = 13): Edition[] {
  return EDITIONS.filter((e) => e.fin >= 50 && e.date <= today() && daysAgo(e.date) <= maxDays).slice(0, limit);
}
export const recapEdition = (id: string): Edition | null => EDITIONS.find((e) => e.id === id && e.fin >= 50 && e.date <= today()) ?? null;

export type Recap = {
  e: Edition; men: RankRow[]; women: RankRow[];
  median: number | null; diff: number | null; dnfPct: number | null;
  prev: { y: number; st: number | null; fin: number; median: number | null }[]; ig: string[];
};
export async function getRecap(e: Edition, podium = 5, withIg = true): Promise<Recap> {
  const [m, w, ig] = await Promise.all([
    getEditionResults(e.id, { sex: "M", size: podium }), getEditionResults(e.id, { sex: "F", size: podium }),
    withIg ? igFor(e.id) : Promise.resolve([] as string[]),
  ]);
  const st = edStats(e.id);
  const rs = e.slug ? raceStatsFor(e.slug) : null;
  const prev = (rs?.editions ?? []).filter((x) => x.date < e.date).slice(0, 3).map((x) => ({ y: x.y, st: x.st, fin: x.fin, median: x.med.finish ?? null }));
  return {
    e, men: m.rows, women: w.rows, median: st?.finish ? st.finish[10] : null, diff: st?.d.finish ?? null,
    dnfPct: e.st && e.st > e.fin ? Math.round((100 * (e.st - e.fin)) / e.st) : null, prev, ig,
  };
}
async function igFor(id: string): Promise<string[]> {
  try {
    const { data } = await createPublicClient().from("mag_ig").select("url").eq("edition_id", id).order("pos").limit(6);
    return ((data ?? []) as { url: string }[]).map((x) => x.url).filter((u) => /^https:\/\/www\.instagram\.com\/(p|reel)\/[A-Za-z0-9_-]+\/?$/.test(u));
  } catch { return []; }
}

type Txt = Record<string, string>;
export const MAG: Record<"en" | "it", Txt> = {
  en: {
    kicker: "Race weekend", justRaced: "Just raced", latest: "Latest race on record", weekend: "Over the last weeks", upcoming: "Coming up", stories: "From the data", archive: "All previews",
    readRecap: "Read the race report", fullResults: "Full results", racePage: "Race guide",
    hWin2: "{race}: {m} wins in {tm}, {w} takes the women's race", hWin1: "{race}: {m} wins in {tm}", hNone: "{race}: {fin} at the finish",
    dek: "{fin} finishers on {date}. Median time {med}{diff}.", dekDiffSlow: ", {p}% slower than the average race of this distance", dekDiffFast: ", {p}% faster than the average race of this distance",
    finishers: "Finishers", median: "Median time", starters: "Starters", dnf: "Did not finish", vsAvg: "Against the average race", slower: "slower", faster: "faster",
    men: "Men", women: "Women", podium: "The podium", day: "The day in numbers", prev: "Against previous editions", year: "Year", social: "From Instagram",
    socialNote: "Posts are shown from Instagram and belong to their authors.", recap: "Race report", winnerM: "Men's winner", winnerW: "Women's winner",
    convert: "What is this time worth on another course?", days: "{n} days ago", yesterday: "yesterday", todayW: "today", inDays: "in {n} days",
    storyConvT: "The fastest and slowest courses", storyConvP: "Every race ordered by how the same athletes performed on different courses.",
    storyRankT: "The fastest athletes, country by country", storyRankP: "Best times on full-course editions and the athletes with the most finishes.",
    lead: "Results, winners and numbers from the races just finished, and what to expect from the ones coming up.", noNames: "Podium not available for this edition.",
    qWho: "Who won {race}?", aWho2: " won the men's race in {tm} and ", aWho2b: " the women's race in {tw}.", aWho1: " won in {tm}.",
    aFin: "{fin} athletes finished{dnf}.", aMed: " The median finish time was {med}{diff}.", aDnf: " out of {st} starters ({p}% did not finish)",
    prevRes: "Results of the last edition: {race}", qMore: "Where are the full {race} results?", aMore1: "Every finisher with swim, bike and run splits, by gender and age group, is in the ", aMoreRes: "full results of {race}", aMore2: ". Course profile, weather and logistics are in the ", aMoreRace: "{name} race guide", aMore3: ".",
    seoTitle: "IRONMAN and 70.3 race reports, results and previews", crumb: "Magazine",
  },
  it: {
    kicker: "Il weekend di gara", justRaced: "Appena corsa", latest: "Ultima gara in archivio", weekend: "Nelle ultime settimane", upcoming: "In arrivo", stories: "Dai dati", archive: "Tutte le anteprime",
    readRecap: "Leggi il racconto della gara", fullResults: "Classifica completa", racePage: "Guida alla gara",
    hWin2: "{race}: vince {m} in {tm}, tra le donne {w}", hWin1: "{race}: vince {m} in {tm}", hNone: "{race}: {fin} al traguardo",
    dek: "{fin} arrivati il {date}. Tempo mediano {med}{diff}.", dekDiffSlow: ", il {p}% più lento della gara media di questa distanza", dekDiffFast: ", il {p}% più veloce della gara media di questa distanza",
    finishers: "Arrivati", median: "Tempo mediano", starters: "Partiti", dnf: "Ritirati", vsAvg: "Rispetto alla gara media", slower: "più lenta", faster: "più veloce",
    men: "Uomini", women: "Donne", podium: "Il podio", day: "La giornata in numeri", prev: "Rispetto alle edizioni precedenti", year: "Anno", social: "Da Instagram",
    socialNote: "I post sono mostrati da Instagram e restano dei loro autori.", recap: "Racconto di gara", winnerM: "Vincitore", winnerW: "Vincitrice",
    convert: "Quanto vale questo tempo su un altro percorso?", days: "{n} giorni fa", yesterday: "ieri", todayW: "oggi", inDays: "tra {n} giorni",
    storyConvT: "I percorsi più veloci e più lenti", storyConvP: "Tutte le gare ordinate da come sono andati gli stessi atleti su percorsi diversi.",
    storyRankT: "Gli atleti più veloci, paese per paese", storyRankP: "I migliori tempi sulle edizioni a percorso completo e chi ha finito più gare.",
    lead: "Risultati, vincitori e numeri delle gare appena concluse, e cosa aspettarsi da quelle in arrivo.", noNames: "Podio non disponibile per questa edizione.",
    qWho: "Chi ha vinto {race}?", aWho2: " ha vinto la gara maschile in {tm} e ", aWho2b: " quella femminile in {tw}.", aWho1: " ha vinto in {tm}.",
    aFin: "{fin} atleti al traguardo{dnf}.", aMed: " Il tempo mediano è stato {med}{diff}.", aDnf: " su {st} partiti (il {p}% si è ritirato)",
    prevRes: "Risultati dell'ultima edizione: {race}", qMore: "Dove trovo la classifica completa di {race}?", aMore1: "Tutti gli arrivati con i tempi di nuoto, bici e corsa, per sesso e categoria, sono nella ", aMoreRes: "classifica completa di {race}", aMore2: ". Percorso, meteo e logistica sono nella ", aMoreRace: "guida a {name}", aMore3: ".",
    seoTitle: "racconti di gara, risultati e anteprime IRONMAN e 70.3", crumb: "Magazine",
  },
};
export const magLang = (l: Lang | string): "en" | "it" => (l === "it" ? "it" : "en");
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));

export function recapHeadline(r: Recap, l: "en" | "it"): string {
  const x = MAG[l], race = editionLabel(r.e), m = r.men[0], w = r.women[0];
  if (m?.name && w?.name) return fill(x.hWin2, { race, m: m.name, tm: hms(m.finish), w: w.name });
  if (m?.name) return fill(x.hWin1, { race, m: m.name, tm: hms(m.finish) });
  return fill(x.hNone, { race, fin: r.e.fin.toLocaleString(l === "it" ? "it-IT" : "en-GB") });
}
export function recapDek(r: Recap, l: "en" | "it", locale: string): string {
  const x = MAG[l];
  const date = new Date(`${r.e.date}T12:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const p = r.diff == null || Math.abs(r.diff) < 1 ? "" : fill(r.diff > 0 ? x.dekDiffSlow : x.dekDiffFast, { p: Math.abs(r.diff).toLocaleString(locale, { maximumFractionDigits: 1 }) });
  return fill(x.dek, { fin: r.e.fin.toLocaleString(locale), date, med: r.median ? hms(r.median) : "–", diff: p });
}
export function ago(date: string, l: "en" | "it"): string {
  const n = daysAgo(date), x = MAG[l];
  return n <= 0 ? x.todayW : n === 1 ? x.yesterday : fill(x.days, { n });
}
export const isFresh = (date: string) => daysAgo(date) <= 7;
export { fill as magFill };
