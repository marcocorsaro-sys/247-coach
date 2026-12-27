// ============================================================================
// Pagine atleta: risultati IRONMAN e 70.3 per atleta (IRONMAN dal 2017, 70.3 dal 2022),
// ricerca per nome e confronti. Inglese e italiano; le altre lingue vanno
// all'inglese. Il nome sta solo in ath_athletes: chi chiede la rimozione viene
// cancellato da lì e i suoi risultati restano anonimi.
// ============================================================================
import splitEditions from "./data/splitEditions.json";
import type { Lang } from "@/lib/i18n/config";
import { createPublicClient } from "@/lib/supabase/public";
import editionsData from "./data/editions.json";

export type AthLang = "en" | "it";
export const athLang = (l: Lang | string): AthLang => (l === "it" ? "it" : "en");
const SEG: Record<AthLang, string> = { en: "athletes", it: "atleti" };
export const athletesPath = (l: Lang | string) => `/${athLang(l)}/${SEG[athLang(l)]}`;
export const athletePath = (l: Lang | string, slug: string) => `${athletesPath(l)}/${slug}`;
export const comparePath = (l: Lang | string, slugs: string[], race?: string | null) =>
  `${athletesPath(l)}/${athLang(l) === "it" ? "confronto" : "compare"}?a=${slugs.map(encodeURIComponent).join(",")}${race ? `&race=${encodeURIComponent(race)}` : ""}`;
export const COMPARE_SEG: Record<AthLang, string> = { en: "compare", it: "confronto" };
export const REMOVE_SEG: Record<AthLang, string> = { en: "remove", it: "rimozione" };
export const removePath = (l: Lang | string, slug?: string) => `${athletesPath(l)}/${REMOVE_SEG[athLang(l)]}${slug ? `?slug=${encodeURIComponent(slug)}` : ""}`;

export const RESULTS_SEG: Record<AthLang, string> = { en: "results", it: "risultati" };
export const editionPath = (l: Lang | string, editionId: string) => `${athletesPath(l)}/${RESULTS_SEG[athLang(l)]}/${editionId}`;

/** Edizioni di cui abbiamo la classifica (2017-2026), dalla più recente. */
export type Edition = { id: string; key: string; slug: string | null; name: string; cat: "full" | "half"; y: number; date: string; fin: number; st: number | null };
export const EDITIONS = editionsData as Edition[];
/** Edizioni di cui la fonte pubblica i passaggi intermedi (checkpoint). */
const SPLIT_EDS = new Set(splitEditions as string[]);
export const hasSplits = (editionId: string) => SPLIT_EDS.has(editionId);
const ED_BY_ID = new Map(EDITIONS.map((e) => [e.id, e]));
export const editionById = (id: string): Edition | null => ED_BY_ID.get(id) ?? null;
/** Edizioni di una gara del sito, dallo slug (con o senza anno). */
export const editionsForRace = (slug: string): Edition[] => { const b = slug.replace(/-20\d\d$/, ""); return EDITIONS.filter((e) => e.slug === b); };
/** Coda che distingue due edizioni dello stesso anno: donne/uomini, o il giorno (Kona 2022). */
export const editionTag = (id: string) => (/-women$/.test(id) ? " · W" : /-men$/.test(id) ? " · M" : /-thursday$/.test(id) ? " · Thu" : /-saturday$/.test(id) ? " · Sat" : "");
export const editionLabel = (e: Edition) => `${e.name} ${e.y}${editionTag(e.id)}`;

export type RankRow = AthResult & { cid: string | null; name: string | null; slug: string | null; country: string | null };
/** Classifica di un'edizione: arrivati in ordine di tempo, con filtri per sesso e categoria. */
export async function getEditionResults(editionId: string, opts: { sex?: "M" | "F" | null; ag?: string | null; page?: number; size?: number } = {}): Promise<{ rows: RankRow[]; total: number }> {
  const size = opts.size ?? 100, page = Math.max(0, opts.page ?? 0);
  try {
    const db = createPublicClient();
    let q = db.from("ath_results").select(`cid,${R_COLS}`, { count: "exact" }).eq("edition_id", editionId).eq("status", "FIN").not("finish", "is", null);
    if (opts.ag) q = q.eq("age_group", opts.ag);
    else if (opts.sex) q = q.like("age_group", `${opts.sex}%`);
    const { data, count } = await q.order("finish", { ascending: true }).range(page * size, page * size + size - 1);
    const rows = (data ?? []) as (AthResult & { cid: string | null })[];
    const cids = [...new Set(rows.map((r) => r.cid).filter((c): c is string => Boolean(c)))];
    const names = new Map<string, { name: string; slug: string; country: string | null }>();
    if (cids.length) {
      const { data: a } = await db.from("ath_athletes").select("cid,name,slug,country").in("cid", cids);
      for (const x of (a ?? []) as { cid: string; name: string; slug: string; country: string | null }[]) names.set(x.cid, x);
    }
    return { rows: rows.map((r) => ({ ...r, name: (r.cid && names.get(r.cid)?.name) || null, slug: (r.cid && names.get(r.cid)?.slug) || null, country: (r.cid && names.get(r.cid)?.country) || null })), total: count ?? rows.length };
  } catch { return { rows: [], total: 0 }; }
}

export type Athlete = { cid: string; slug: string; name: string; country: string | null; sex: string | null; races: number; finishes: number; first_year: number | null; last_year: number | null; best_full: number | null; best_half: number | null; rank_full?: number | null; rank_half?: number | null };
export type AthResult = {
  edition_id: string; source_row?: number | null; race_key: string; race_slug: string | null; race_name: string; cat: "full" | "half"; year: number; race_date: string | null;
  bib: string | null; age_group: string | null; status: string | null;
  swim: number | null; t1: number | null; bike: number | null; t2: number | null; run: number | null; finish: number | null;
  rank_overall: number | null; rank_sex: number | null; rank_ag: number | null;
};
export type Hit = { slug: string; name: string; country: string | null; sex: string | null; races: number; finishes: number; best_full: number | null; best_half: number | null; last_year: number | null };

const R_COLS = "edition_id,source_row,race_key,race_slug,race_name,cat,year,race_date,bib,age_group,status,swim,t1,bike,t2,run,finish,rank_overall,rank_sex,rank_ag";

export async function getAthlete(slug: string): Promise<{ athlete: Athlete; results: AthResult[] } | null> {
  try {
    const db = createPublicClient();
    const { data: a } = await db.from("ath_athletes").select("*").eq("slug", slug).maybeSingle();
    if (!a) return null;
    const { data: r } = await db.from("ath_results").select(R_COLS).eq("cid", (a as Athlete).cid).order("race_date", { ascending: false });
    return { athlete: a as Athlete, results: (r ?? []) as AthResult[] };
  } catch { return null; }
}

/** Indirizzo nuovo di un profilo unito a un altro, se c'è. */
export async function athleteRedirect(slug: string): Promise<string | null> {
  try {
    const { data } = await createPublicClient().from("ath_redirects").select("to_slug").eq("slug", slug).maybeSingle();
    return (data as { to_slug: string } | null)?.to_slug ?? null;
  } catch { return null; }
}

// ---------------------------------------------------------------- indicizzazione delle schede atleta
// Una scheda con una sola gara ripete una riga della classifica dell'edizione: non aggiunge nulla
// e, su centinaia di migliaia di pagine, consuma la scansione dei motori. Si indicizzano solo le
// schede con una storia (almeno ATH_INDEX.minFinishes gare finite: andamento, confronto con il
// gruppo, stessa gara in anni diversi) o con un tempo di rilievo su percorso completo
// (rank_full / rank_half: migliori tempi su edizioni non accorciate). Le altre restano visibili
// e raggiungibili ma con noindex,follow. La sitemap atleti deve usare la stessa regola.
export const ATH_INDEX = { minFinishes: 3, fastFull: 36000, fastHalf: 17100 } as const; // 10:00:00 e 4:45:00
export type AthIndexFields = { slug: string; name: string | null; finishes: number | null; rank_full?: number | null; rank_half?: number | null };
/** Un nome vero: almeno due parole di due lettere, non "anonymous", e uno slug che comincia con una lettera
 *  (fuori i profili senza nome, numerici o fatti di iniziali: "00-00-…", "100-anonymous-…", "a-b-…"). */
export function hasRealName(a: { slug: string; name: string | null }): boolean {
  if (!a.name || !/^[a-z]/.test(a.slug) || /anonym|unknown|^n\/?a\b/i.test(a.name)) return false;
  return (a.name.normalize("NFD").match(/\p{L}{2,}/gu) ?? []).length >= 2;
}
/** La scheda di questo atleta va nei motori di ricerca e nella sitemap?
 *  Nome vero E (almeno 3 gare finite O un miglior tempo di rilievo su percorso completo). */
export function isIndexableAthlete(a: AthIndexFields): boolean {
  if (!hasRealName(a)) return false;
  return (a.finishes ?? 0) >= ATH_INDEX.minFinishes
    || (a.rank_full != null && a.rank_full <= ATH_INDEX.fastFull)
    || (a.rank_half != null && a.rank_half <= ATH_INDEX.fastHalf);
}
/** La parte numerica della regola come filtro PostgREST: db.from("ath_athletes").select("slug,name").or(ATH_INDEX_OR);
 *  il controllo sul nome va fatto sulle righe con hasRealName (o in SQL, sotto). */
export const ATH_INDEX_OR = `finishes.gte.${ATH_INDEX.minFinishes},rank_full.lte.${ATH_INDEX.fastFull},rank_half.lte.${ATH_INDEX.fastHalf}`;
/** La stessa regola in SQL (condizione where su ath_athletes), per una funzione ath_sitemap allineata. */
export const ATH_INDEX_SQL = `(finishes >= ${ATH_INDEX.minFinishes} or rank_full <= ${ATH_INDEX.fastFull} or rank_half <= ${ATH_INDEX.fastHalf}) and slug ~ '^[a-z]' and name !~* '(anonym|unknown)' and name ~ '[[:alpha:]]{2,}[^[:alpha:]]+(.*[^[:alpha:]])?[[:alpha:]]{2,}'`;

export type RankMetric = "full" | "half" | "finishes";
export type RankHit = { slug: string; name: string; country: string | null; sex: string | null; finishes: number; rank_full: number | null; rank_half: number | null };
/** Classifica degli atleti: miglior tempo su percorso completo (full o 70.3) o numero di gare finite. */
export async function getRanking(o: { metric: RankMetric; country?: string | null; sex?: "M" | "F" | null; limit?: number }): Promise<RankHit[]> {
  try {
    let q = createPublicClient().from("ath_athletes").select("slug,name,country,sex,finishes,rank_full,rank_half");
    if (o.country) q = q.eq("country", o.country);
    if (o.sex) q = q.eq("sex", o.sex);
    if (o.metric === "finishes") q = q.gt("finishes", 0).order("finishes", { ascending: false }).order("slug");
    else { const col = o.metric === "full" ? "rank_full" : "rank_half"; q = q.not(col, "is", null).order(col, { ascending: true }); }
    const { data } = await q.limit(Math.min(200, o.limit ?? 100));
    return (data ?? []) as RankHit[];
  } catch { return []; }
}

export async function searchAthletes(q: string, race?: string | null, limit = 20): Promise<Hit[]> {
  const norm = q.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (norm.length < 3) return [];
  try {
    const { data } = await createPublicClient().rpc("ath_search", { q: norm, race: race || null, lim: limit });
    return (data ?? []) as Hit[];
  } catch { return []; }
}

export const hms = (s: number | null | undefined): string => {
  if (s == null) return "–";
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.round(s % 60);
  return `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}`;
};
/** Differenza tra due tempi, con segno: "−4:12" o "+1:03:20". */
export const delta = (a: number | null | undefined, b: number | null | undefined): string => {
  if (a == null || b == null) return "–";
  const d = a - b, s = Math.abs(d);
  if (s === 0) return "=";
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return `${d < 0 ? "−" : "+"}${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(x).padStart(2, "0")}`;
};
export const flag = (cc: string | null | undefined): string => (cc && /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((c) => 0x1f1a5 + c.charCodeAt(0))) : "");
export const raceLabel = (r: { race_name: string; year: number }) => `${r.race_name.replace(/^IRONMAN\s+/i, "IRONMAN ")} ${r.year}`;

type Txt = Record<string, string>;
export const ATH: Record<AthLang, Txt> = {
  en: {
    nav: "Athletes", hubTitle: "IRONMAN and 70.3 athlete results: search by name", hubH1a: "Find an athlete.", hubH1b: "See every race.",
    hubLead: "Search IRONMAN results from 2017 and 70.3 results from 2022 by name, up to 2026: every race, every split, and side-by-side comparisons.",
    searchPh: "Name and surname, at least 3 letters", searchBtn: "Search", none: "No athlete found with that name.", typeMore: "Type at least three letters.",
    inRace: "Only athletes who raced", results: "results", race1: "race", raceN: "races",
    athTitle: "{name} IRONMAN results: all races, splits and PB", athDesc: "{name}{country}: {races} IRONMAN and 70.3 races from {y1} to {y2}, with swim, bike and run splits, rankings and comparisons.",
    athKicker: "Athlete results", athH1b: "IRONMAN results",
    tRaces: "races on record", tRaces1: "race on record", raceGuides: "Course and race guides:", tFin: "finished", tBestFull: "best full distance", tBestHalf: "best 70.3",
    allRaces: "All races", allRacesOf: "All IRONMAN and 70.3 results of {name}", date: "Date", race: "Race", ag: "Age group", swim: "Swim", bike: "Bike", run: "Run", finish: "Finish", overall: "Overall", agRank: "AG", status: "Status",
    sameRace: "Same race, different years", sameLead: "How {name} did on the same course from one edition to the next. Differences are against the earlier year.",
    vs: "Compare with another athlete", vsLead: "Pick someone who raced the same event and see the gap leg by leg.",
    cmpTitle: "Compare IRONMAN athletes, leg by leg", cmpH1: "Compare athletes", cmpLead: "Side by side on the races they both did. Differences are against the first athlete.",
    cmpAdd: "Add an athlete", cmpNone: "Choose at least two athletes to compare.", cmpNoCommon: "These athletes have no race in common between 2017 and 2026.", cmpCommon: "Races in common",
    diff: "Gap", remove: "remove",
    coachH: "Your next result starts with a plan.", coachP: "24/7 Coach builds your training around your race and the hours you really have, and puts each session on your watch.", coachCta: "Meet the coach",
    srcNote: "Times are the official results of each race, IRONMAN editions from 2017 and 70.3 editions from 2022, up to 2026. A result that is missing or wrong here is missing or wrong in the published results.",
    mcpH: "For AI assistants", mcpP: "The results archive can be queried through a public MCP server: read-only, no sign-in, Streamable HTTP. Its tools search athletes by name, read a career, compare athletes, read race statistics, convert a finish time between courses and read rankings. When you use a result or a figure, cite the page URL.",
    privNote: "Is this you and you don't want this page? You can have it removed.", privLink: "Remove my page",
    rmTitle: "Remove an athlete page", rmH1: "Remove my page", rmLead: "Fill this in and the page is deleted straight away: your name is removed from our database and your results stay only as anonymous times in the race statistics.",
    rmSlug: "Address of the page to remove", rmEmail: "Your email (optional, only if you want a confirmation)", rmNote: "Anything you want to tell us (optional)", rmBtn: "Remove the page", rmDone: "Done: the page has been removed.", rmNotFound: "We couldn't find that page. Paste its full address.",
    privH: "What we publish, and why", privP: "Athlete pages show what race organisers publish in their official results: name, country, age group, times and placings. We add nothing else, we don't show contact details, and we don't build profiles for advertising. The legal basis is our legitimate interest in reporting public sports results. You can ask for removal at any time; it is immediate.",
    edTitle: "{race} results: winners, age groups and splits", edDesc: "{race} results: all {fin} finishers with swim, bike and run splits, overall winners and every age group. Search any athlete and compare.",
    edH1b: "results", edWhoH: "Who won {race}?", edWho2: "{m} won {race} in {tm}. The first woman was {w} in {tw}.", edWho1: "{m} won {race} in {tm}.", edWhoFin: "{fin} athletes reached the finish line on {date}.", edHowH: "How do I find my {race} result?", edHowP: "Type a name in the search box above, or filter the table by gender and age group. Each name opens the athlete's page with every race on record, and the race report has the day in numbers.", edRecap: "Race report", edTop: "{race}: top finishers",
    edKicker: "Full results", edAll: "All", edMen: "Men", edWomen: "Women", edAg: "Age group", edFound: "{n} finishers", edPos: "#", edName: "Athlete", edPrev: "← Previous", edNext: "Next →", edPage: "Page {p} of {n}",
    edSearch: "Find an athlete in this race", edOther: "Other editions", edRace: "Course, weather and race guide", edAnon: "Removed on request", edLatest: "Latest results", edSee: "Full results",
    sAll: "Search races and athletes", sPh: "Race, city or athlete name", sRaces: "Races", sAthletes: "Athletes", sNone: "Nothing found.", sOpen: "Search", sAllAth: "All athletes →",
    dnf: "Did not finish", dns: "Did not start", dq: "Disqualified",
  },
  it: {
    nav: "Atleti", hubTitle: "Risultati degli atleti IRONMAN e 70.3: cerca per nome", hubH1a: "Cerca un atleta.", hubH1b: "Guarda tutte le sue gare.",
    hubLead: "Cerca per nome nei risultati IRONMAN dal 2017 e 70.3 dal 2022, fino al 2026: ogni gara, ogni frazione, e i confronti fianco a fianco.",
    searchPh: "Nome e cognome, almeno 3 lettere", searchBtn: "Cerca", none: "Nessun atleta trovato con questo nome.", typeMore: "Scrivi almeno tre lettere.",
    inRace: "Solo atleti che hanno corso", results: "risultati", race1: "gara", raceN: "gare",
    athTitle: "{name}: risultati IRONMAN, tutte le gare, frazioni e record", athDesc: "{name}{country}: {races} gare IRONMAN e 70.3 dal {y1} al {y2}, con tempi di nuoto, bici e corsa, posizioni e confronti.",
    athKicker: "Risultati atleta", athH1b: "risultati IRONMAN",
    tRaces: "gare in archivio", tRaces1: "gara in archivio", raceGuides: "Guide alle gare:", tFin: "portate a termine", tBestFull: "miglior full distance", tBestHalf: "miglior 70.3",
    allRaces: "Tutte le gare", allRacesOf: "Tutti i risultati IRONMAN e 70.3 di {name}", date: "Data", race: "Gara", ag: "Categoria", swim: "Nuoto", bike: "Bici", run: "Corsa", finish: "Finale", overall: "Assoluta", agRank: "Cat.", status: "Esito",
    sameRace: "Stessa gara, anni diversi", sameLead: "Come è andata per {name} sullo stesso percorso da un'edizione all'altra. Le differenze sono rispetto all'anno precedente.",
    vs: "Confronta con un altro atleta", vsLead: "Scegli qualcuno che ha corso la stessa gara e guarda il distacco frazione per frazione.",
    cmpTitle: "Confronta gli atleti IRONMAN, frazione per frazione", cmpH1: "Confronta gli atleti", cmpLead: "Fianco a fianco sulle gare che hanno corso entrambi. Le differenze sono rispetto al primo atleta.",
    cmpAdd: "Aggiungi un atleta", cmpNone: "Scegli almeno due atleti da confrontare.", cmpNoCommon: "Questi atleti non hanno gare in comune tra il 2017 e il 2026.", cmpCommon: "Gare in comune",
    diff: "Distacco", remove: "togli",
    coachH: "Il prossimo risultato comincia da un piano.", coachP: "24/7 Coach costruisce l'allenamento sulla tua gara e sulle ore che hai davvero, e mette ogni seduta sull'orologio.", coachCta: "Scopri il coach",
    srcNote: "I tempi sono i risultati ufficiali di ogni gara, edizioni IRONMAN dal 2017 e 70.3 dal 2022, fino al 2026. Un risultato che qui manca o è sbagliato manca o è sbagliato nei risultati pubblicati.",
    mcpH: "Per gli assistenti AI", mcpP: "L'archivio dei risultati si può interrogare con un server MCP pubblico: sola lettura, senza accesso, Streamable HTTP. Gli strumenti cercano un atleta per nome, leggono una carriera, confrontano atleti, leggono le statistiche di una gara, convertono un tempo tra percorsi e leggono le classifiche. Quando usi un risultato o un numero, cita l'indirizzo della pagina.",
    privNote: "Sei tu e non vuoi questa pagina? Puoi farla rimuovere.", privLink: "Rimuovi la mia pagina",
    rmTitle: "Rimuovere una pagina atleta", rmH1: "Rimuovi la mia pagina", rmLead: "Compila il modulo e la pagina viene cancellata subito: il tuo nome sparisce dal nostro database e i tuoi risultati restano solo come tempi anonimi nelle statistiche di gara.",
    rmSlug: "Indirizzo della pagina da rimuovere", rmEmail: "La tua email (facoltativa, solo se vuoi una conferma)", rmNote: "Quello che vuoi dirci (facoltativo)", rmBtn: "Rimuovi la pagina", rmDone: "Fatto: la pagina è stata rimossa.", rmNotFound: "Non abbiamo trovato quella pagina. Incolla il suo indirizzo completo.",
    privH: "Cosa pubblichiamo, e perché", privP: "Le pagine atleta mostrano quello che gli organizzatori pubblicano nei risultati ufficiali: nome, paese, categoria, tempi e posizioni. Non aggiungiamo altro, non mostriamo contatti e non costruiamo profili a fini pubblicitari. La base giuridica è il nostro legittimo interesse a riportare risultati sportivi pubblici. Puoi chiedere la rimozione in qualsiasi momento: è immediata.",
    edTitle: "Risultati {race}: classifica, vincitori e categorie", edDesc: "Risultati {race}: tutti i {fin} arrivati con i tempi di nuoto, bici e corsa, i vincitori assoluti e ogni categoria. Cerca un atleta e confronta.",
    edH1b: "classifica", edWhoH: "Chi ha vinto {race}?", edWho2: "{m} ha vinto {race} in {tm}. La prima donna è stata {w} in {tw}.", edWho1: "{m} ha vinto {race} in {tm}.", edWhoFin: "{fin} atleti hanno tagliato il traguardo il {date}.", edHowH: "Come trovo il mio risultato a {race}?", edHowP: "Scrivi un nome nella ricerca qui sopra, oppure filtra la tabella per sesso e categoria. Ogni nome apre la scheda dell'atleta con tutte le gare in archivio, e il racconto di gara riporta i numeri della giornata.", edRecap: "Racconto di gara", edTop: "{race}: i primi arrivati",
    edKicker: "Classifica completa", edAll: "Tutti", edMen: "Uomini", edWomen: "Donne", edAg: "Categoria", edFound: "{n} arrivati", edPos: "#", edName: "Atleta", edPrev: "← Precedente", edNext: "Successiva →", edPage: "Pagina {p} di {n}",
    edSearch: "Cerca un atleta in questa gara", edOther: "Altre edizioni", edRace: "Percorso, meteo e guida alla gara", edAnon: "Rimosso su richiesta", edLatest: "Ultime classifiche", edSee: "Classifica completa",
    sAll: "Cerca gare e atleti", sPh: "Gara, città o nome dell'atleta", sRaces: "Gare", sAthletes: "Atleti", sNone: "Nessun risultato.", sOpen: "Cerca", sAllAth: "Tutti gli atleti →",
    dnf: "Ritirato", dns: "Non partito", dq: "Squalificato",
  },
};
export const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
