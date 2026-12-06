// ============================================================================
// Carriera di un atleta: posizione rispetto al gruppo e tempi "a parità di
// percorso". Tutto viene da lib/site/data/editionStats.json: per ogni edizione
// la distribuzione dei tempi (ogni 5%) e quanto quell'edizione è stata più
// lenta o più veloce della gara media, misurato sugli stessi atleti.
// ============================================================================
import data from "./data/editionStats.json";
import { athletesPath, athLang, type AthLang, type AthResult } from "./athletes";
import type { Lang } from "@/lib/i18n/config";

export type CLeg = "finish" | "swim" | "bike" | "run";
export const CLEGS: CLeg[] = ["swim", "bike", "run", "finish"];
type ES = Partial<Record<CLeg, number[]>> & { d: Partial<Record<CLeg, number>> };
const ED = data as unknown as Record<string, ES>;
export const edStats = (id: string): ES | null => ED[id] ?? null;

/** Quota di arrivati più lenti di questo tempo (0-100), o null senza distribuzione. */
export function betterThan(id: string, leg: CLeg, secs: number | null | undefined): number | null {
  const q = ED[id]?.[leg];
  if (!q || secs == null || secs <= 0) return null;
  if (secs <= q[0]) return 100;
  if (secs >= q[q.length - 1]) return 0;
  let i = 1;
  while (i < q.length && q[i] < secs) i++;
  const span = q[i] - q[i - 1] || 1;
  const pct = ((i - 1) + (secs - q[i - 1]) / span) * 5;
  return Math.max(0, Math.min(100, Math.round(100 - pct)));
}
/** Tempo riportato alla gara media della stessa distanza, o null se l'edizione non ha indice. */
export function adjusted(id: string, leg: CLeg, secs: number | null | undefined): number | null {
  const d = ED[id]?.d?.[leg];
  if (d == null || secs == null || secs <= 0) return null;
  return Math.round(secs / (1 + d / 100));
}

export type CareerRow = { r: AthResult; adj: number | null; pct: Partial<Record<CLeg, number | null>> };
export function careerRows(results: AthResult[]): CareerRow[] {
  return results.filter((r) => r.status === "FIN" && r.finish).map((r) => ({
    r, adj: adjusted(r.edition_id, "finish", r.finish),
    pct: Object.fromEntries(CLEGS.map((k) => [k, betterThan(r.edition_id, k, r[k])])) as Partial<Record<CLeg, number | null>>,
  }));
}

const EQ_SEG: Record<AthLang, string> = { en: "equivalent", it: "equivalente" };
const CL_SEG: Record<AthLang, string> = { en: "claim", it: "rivendica" };
const RK_SEG: Record<AthLang, string> = { en: "rankings", it: "classifiche" };
export const RANK_SEG = RK_SEG;
export const RANK_COUNTRIES = ["US", "GB", "FR", "DE", "AU", "CA", "BR", "MX", "IT", "ZA", "ES", "NL", "BE", "SE", "DK", "PL", "IE", "CH", "AR", "CO", "AT", "NZ", "JP", "CL", "PH", "KR", "IN", "PT", "TW", "CZ", "NO", "FI", "VN", "CN", "IL", "EC", "EE", "MY", "SG", "PE", "UA", "GR", "TR", "CR", "SK", "HU", "VE", "HK", "LT", "KZ", "GT", "PR", "UY", "MA", "HR", "SI", "TH", "RO", "LU"];
// ---------------------------------------------------------------- classifiche: URL a percorso
// /en/athletes/rankings                      mondo, distanza completa
// /en/athletes/rankings/italy                un paese, distanza completa
// /en/athletes/rankings/italy/70-3           un paese, 70.3   (…/most-finishes: più gare finite)
// /en/athletes/rankings/world/70-3           mondo, 70.3
// Il sesso resta un filtro (?sex=M|F, noindex). I vecchi indirizzi ?c=IT&m=half fanno redirect qui.
export type RankSel = { c: string | null; m: "full" | "half" | "finishes" };
const RK_METRIC: Record<AthLang, Record<"half" | "finishes", string>> = { en: { half: "70-3", finishes: "most-finishes" }, it: { half: "70-3", finishes: "piu-gare" } };
const RK_WORLD: Record<AthLang, string> = { en: "world", it: "mondo" };
const RK_LOCALE: Record<AthLang, string> = { en: "en-GB", it: "it-IT" };
const RK_LANGS: AthLang[] = ["en", "it"];
const slugify = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const regionName = (cc: string, l: AthLang): string | null => { try { return new Intl.DisplayNames([RK_LOCALE[l]], { type: "region", fallback: "none" }).of(cc) ?? null; } catch { return null; } };
// Slug dei paesi in elenco (stesso ordine di RANK_COUNTRIES): fissati qui, così gli indirizzi indicizzati non
// cambiano se cambia il nome che il sistema dà a un paese. Gli altri paesi prendono il nome da Intl.
const RK_SLUGS: Record<AthLang, string[]> = {
  en: "united-states united-kingdom france germany australia canada brazil mexico italy south-africa spain netherlands belgium sweden denmark poland ireland switzerland argentina colombia austria new-zealand japan chile philippines south-korea india portugal taiwan czechia norway finland vietnam china israel ecuador estonia malaysia singapore peru ukraine greece turkey costa-rica slovakia hungary venezuela hong-kong lithuania kazakhstan guatemala puerto-rico uruguay morocco croatia slovenia thailand romania luxembourg".split(" "),
  it: "stati-uniti regno-unito francia germania australia canada brasile messico italia sudafrica spagna paesi-bassi belgio svezia danimarca polonia irlanda svizzera argentina colombia austria nuova-zelanda giappone cile filippine corea-del-sud india portogallo taiwan cechia norvegia finlandia vietnam cina israele ecuador estonia malaysia singapore peru ucraina grecia turchia costa-rica slovacchia ungheria venezuela hong-kong lituania kazakistan guatemala portorico uruguay marocco croazia slovenia thailandia romania lussemburgo".split(" "),
};
const RK_NOT_COUNTRY = new Set(["ZZ", "XA", "XB", "EU", "EZ", "UN", "QO"]);
/** Nome del paese nell'URL ("italy", "stati-uniti"); senza nome noto resta la sigla minuscola. */
export function countrySlug(cc: string, l: AthLang): string {
  const i = RANK_COUNTRIES.indexOf(cc);
  if (i >= 0 && RK_SLUGS[l][i]) return RK_SLUGS[l][i];
  const n = regionName(cc, l);
  return (n && slugify(n)) || cc.toLowerCase();
}
let RK_REV: Record<AthLang, Map<string, string>> | null = null;
function rkRev(): Record<AthLang, Map<string, string>> {
  if (RK_REV) return RK_REV;
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const all = [...RANK_COUNTRIES]; // prima i paesi in elenco: a parità di nome vincono loro
  for (const a of A) for (const b of A) if (!all.includes(a + b) && !RK_NOT_COUNTRY.has(a + b)) all.push(a + b);
  const out = { en: new Map<string, string>(), it: new Map<string, string>() };
  for (const l of RK_LANGS) {
    RANK_COUNTRIES.forEach((cc, i) => { if (RK_SLUGS[l][i]) out[l].set(RK_SLUGS[l][i], cc); });
    // anche il nome dato da Intl (es. "turkiye"): si risolve e poi fa redirect allo slug fissato
    for (const cc of all) { const n = regionName(cc, l); const k = n ? slugify(n) : ""; if (k && !out[l].has(k)) out[l].set(k, cc); }
  }
  return (RK_REV = out);
}
/** Dai segmenti dell'URL (paese, distanza) alla selezione; null se non esistono. Accetta gli slug di entrambe le lingue e la sigla ISO. */
export function parseRank(country: string | undefined, metric: string | undefined): RankSel | null {
  let c: string | null = null;
  if (country && !RK_LANGS.some((l) => RK_WORLD[l] === country)) {
    const rev = rkRev();
    c = rev.en.get(country) ?? rev.it.get(country) ?? (/^[a-z]{2}$/.test(country) && !RK_NOT_COUNTRY.has(country.toUpperCase()) && regionName(country.toUpperCase(), "en") ? country.toUpperCase() : null);
    if (!c) return null;
  }
  let m: RankSel["m"] = "full";
  if (metric) {
    const hit = RK_LANGS.flatMap((l) => Object.entries(RK_METRIC[l]) as [RankSel["m"], string][]).find(([, v]) => v === metric);
    if (!hit) return null;
    m = hit[0];
  }
  return { c, m };
}
export const rankPath = (l: Lang | string, o: { c?: string | null; sex?: string | null; m?: string | null } = {}) => {
  const k = athLang(l), m = o.m === "half" || o.m === "finishes" ? o.m : null;
  const c = o.c && /^[A-Z]{2}$/.test(o.c) ? o.c : null;
  const tail = `${c ? `/${countrySlug(c, k)}` : m ? `/${RK_WORLD[k]}` : ""}${m ? `/${RK_METRIC[k][m]}` : ""}`;
  return `${athletesPath(l)}/${RK_SEG[k]}${tail}${o.sex === "M" || o.sex === "F" ? `?sex=${o.sex}` : ""}`;
};
/** Segmento "classifiche" in una delle due lingue. */
export const isRankSeg = (x: string) => RK_LANGS.some((l) => RK_SEG[l] === x);
export const EQUIV_SEG = EQ_SEG, CLAIM_SEG = CL_SEG;
export const equivPath = (l: Lang | string) => `${athletesPath(l)}/${EQ_SEG[athLang(l)]}`;
export const claimPath = (l: Lang | string, slug?: string) => `${athletesPath(l)}/${CL_SEG[athLang(l)]}${slug ? `?slug=${encodeURIComponent(slug)}` : ""}`;

type Txt = Record<string, string>;
export const CAR: Record<AthLang, Txt> = {
  en: {
    sum1: "{name} has {races} IRONMAN and 70.3 {racesW} on record between {y1} and {y2}, {fin} of them finished.", sum1one: "{name} has one race on record: {race}.", sum1y: "{name} has {races} IRONMAN and 70.3 {racesW} on record in {y1}, {fin} of them finished.",
    sumBestFull: "Best full-distance time: {t} at {race}.", sumBestHalf: "Best 70.3 time: {t} at {race}.",
    sumAdj: "On a like-for-like course, the strongest race was {race}: worth {t} on an average course.", sumPct: "At {race} {name} was faster than {p}% of finishers.",
    race1: "race", raceN: "races",
    trendH: "Performance over the years", trendLead: "Each dot is a finished race. The solid line is the actual time; the dashed line is the same time brought to an average course of that distance, so races on different courses can be compared.",
    full: "Full distance", half: "70.3", real: "Actual time", adj: "On an average course", faster: "faster ↑",
    fieldH: "Against the field", fieldLead: "For each race, the share of finishers this athlete was faster than, leg by leg. 50% is the middle of the field.",
    adjCol: "Average-course time", noAdj: "–",
    dlH: "Take these results with you", dlCsv: "Download the results (CSV)", dlCard: "Download the summary card (PNG)", dlNote: "The file contains only this athlete's results as shown on this page.",
    claimLink: "Is this you? Merge profiles or fix a result", eqLink: "What would this time be worth at another race?",
    eqTitle: "Race time converter: what is your IRONMAN time worth on another course?", eqH1a: "What would I do", eqH1b: "at another race?",
    eqLead: "Enter a time you raced. We bring it to another course using how the same athletes performed on both: {n} results from people who finished more than one race.",
    eqFrom: "The race you did", eqTime: "Your finish time (h:mm:ss)", eqDist: "Distance", eqTo: "Compare with", eqAll: "All races",
    eqResult: "Equivalent time", eqSame: "your race", eqFaster: "faster course", eqSlower: "slower course", eqBad: "Enter a time such as 12:30:00.", eqPct: "faster than {p}% of the last edition's finishers",
    eqNote: "It is an estimate from medians: weather on the day, your strengths and how you pace change the result. Courses with a shortened leg are left out of the index.",
    eqTableH: "Every race, from fastest to slowest", eqTableLead: "How much slower or faster each course is than the average race of the same distance, in total and leg by leg.", eqRace: "Race", eqIdx: "Total",
    rkH1a: "The fastest athletes", rkH1b: "{place}", rkWorld: "in the world", rkIn: "from {country}",
    rkT_full: "Fastest IRONMAN athletes {place}: best times ranking", rkT_half: "Fastest IRONMAN 70.3 athletes {place}: best times ranking", rkT_finishes: "Athletes {place} with the most IRONMAN finishes",
    rkD_full: "The 100 fastest IRONMAN athletes {place} by best full-distance time, 2017 to 2026, counting only editions raced on the full course. Men, women and every country.",
    rkD_half: "The 100 fastest IRONMAN 70.3 athletes {place} by best time, 2022 to 2026, counting only editions raced on the full course. Men, women and every country.",
    rkD_finishes: "The 100 athletes {place} with the most IRONMAN and 70.3 races finished between 2017 and 2026, with a link to every result.",
    rkH1_full: "The fastest IRONMAN athletes", rkH1_half: "The fastest 70.3 athletes", rkH1_finishes: "Most IRONMAN finishes",
    rkQ_full: "Who is the fastest IRONMAN athlete {place}?", rkQ_half: "Who is the fastest 70.3 athlete {place}?", rkQ_finishes: "Who has finished the most IRONMAN races {place}?",
    rkA_time: "{name} holds the best time on record {place}: {t}. The table lists the first {n} athletes.", rkA_fin: "{name} has the most finished races on record {place}: {t}. The table lists the first {n} athletes.",
    rkLead: "Best finish times from 2017 to 2026 for IRONMAN and from 2022 for 70.3, counting only editions raced on the full course. Pick a country, a distance or the athletes with the most finishes.",
    rkFull: "Full distance", rkHalf: "70.3", rkFin: "Most finishes", rkAll: "All", rkMen: "Men", rkWomen: "Women", rkCountry: "Country", rkAllC: "All countries", rkBest: "Best time", rkCount: "Races finished", rkNone: "No athletes for this selection.",
    rkNote: "Editions where a leg was shortened or cancelled do not count for best times. Some very fast times may still come from courses that were shorter than standard on the day.", rkLink: "Rankings by country",
    clTitle: "Claim an athlete profile", clH1: "Is this your profile?", clLead: "Some athletes appear twice, because results come from sources that identify people differently, and a few results may be attached to the wrong person. Tell us which pages are yours and what is wrong: we check and fix it by hand.",
    clSlug: "Address of your page", clOther: "Other pages that are also you, or results that are not yours (one per line)", clEmail: "Your email, so we can tell you when it is done", clNote: "Anything that helps us check (optional)", clBtn: "Send the request",
    clDone: "Received. We check each request by hand and write to you when it is done.", clErr: "We couldn't find that page, or the email is missing. Paste the full address of your page.",
    clPriv: "We use your email only to answer this request.",
  },
  it: {
    sum1: "{name} ha in archivio {races} {racesW} IRONMAN e 70.3 tra il {y1} e il {y2}, {fin} portate a termine.", sum1one: "{name} ha in archivio una gara: {race}.", sum1y: "{name} ha in archivio {races} {racesW} IRONMAN e 70.3 nel {y1}, {fin} portate a termine.",
    sumBestFull: "Miglior tempo sulla distanza full: {t} a {race}.", sumBestHalf: "Miglior tempo su 70.3: {t} a {race}.",
    sumAdj: "A parità di percorso la gara più forte è stata {race}: vale {t} su un percorso medio.", sumPct: "A {race} {name} ha chiuso davanti al {p}% degli arrivati.",
    race1: "gara", raceN: "gare",
    trendH: "L'andamento negli anni", trendLead: "Ogni punto è una gara finita. La linea continua è il tempo reale; quella tratteggiata è lo stesso tempo riportato a un percorso medio di quella distanza, così gare su percorsi diversi si possono confrontare.",
    full: "Distanza full", half: "70.3", real: "Tempo reale", adj: "Su un percorso medio", faster: "più veloce ↑",
    fieldH: "Rispetto al gruppo", fieldLead: "Per ogni gara, la quota di arrivati di cui questo atleta è stato più veloce, frazione per frazione. Il 50% è il centro del gruppo.",
    adjCol: "Tempo su percorso medio", noAdj: "–",
    dlH: "Porta con te questi risultati", dlCsv: "Scarica i risultati (CSV)", dlCard: "Scarica la scheda riassuntiva (PNG)", dlNote: "Il file contiene solo i risultati di questo atleta, come li vedi in questa pagina.",
    claimLink: "Sei tu? Unisci i profili o correggi un risultato", eqLink: "Quanto varrebbe questo tempo in un'altra gara?",
    eqTitle: "Convertitore di tempi: quanto vale il tuo tempo IRONMAN su un altro percorso?", eqH1a: "Quanto farei", eqH1b: "in un'altra gara?",
    eqLead: "Inserisci un tempo che hai fatto. Lo riportiamo su un altro percorso usando come sono andati gli stessi atleti su entrambi: {n} risultati di persone che hanno finito più di una gara.",
    eqFrom: "La gara che hai fatto", eqTime: "Il tuo tempo finale (h:mm:ss)", eqDist: "Distanza", eqTo: "Confronta con", eqAll: "Tutte le gare",
    eqResult: "Tempo equivalente", eqSame: "la tua gara", eqFaster: "percorso più veloce", eqSlower: "percorso più lento", eqBad: "Inserisci un tempo come 12:30:00.", eqPct: "più veloce del {p}% degli arrivati dell'ultima edizione",
    eqNote: "È una stima fatta sulle mediane: il meteo del giorno, i tuoi punti di forza e come gestisci la gara cambiano il risultato. I percorsi con una frazione accorciata restano fuori dall'indice.",
    eqTableH: "Tutte le gare, dalla più veloce alla più lenta", eqTableLead: "Quanto ogni percorso è più lento o più veloce della gara media della stessa distanza, sul totale e frazione per frazione.", eqRace: "Gara", eqIdx: "Totale",
    rkH1a: "Gli atleti più veloci", rkH1b: "{place}", rkWorld: "del mondo", rkIn: "· {country}",
    rkT_full: "Classifica IRONMAN {place}: gli atleti più veloci e i migliori tempi", rkT_half: "Classifica IRONMAN 70.3 {place}: gli atleti più veloci e i migliori tempi", rkT_finishes: "Classifica IRONMAN {place}: gli atleti con più gare finite",
    rkD_full: "Classifica IRONMAN {place}: i 100 atleti più veloci per miglior tempo sulla distanza completa, dal 2017 al 2026, contando solo le edizioni a percorso completo. Uomini, donne e tutti i paesi.",
    rkD_half: "Classifica IRONMAN 70.3 {place}: i 100 atleti più veloci per miglior tempo, dal 2022 al 2026, contando solo le edizioni a percorso completo. Uomini, donne e tutti i paesi.",
    rkD_finishes: "Classifica {place}: i 100 atleti con più gare IRONMAN e 70.3 portate a termine tra il 2017 e il 2026, con il link a ogni risultato.",
    rkH1_full: "Gli atleti IRONMAN più veloci", rkH1_half: "Gli atleti 70.3 più veloci", rkH1_finishes: "Più gare IRONMAN finite", rkWorldT: "mondiale",
    rkQ_full: "Chi è l'atleta IRONMAN più veloce? Classifica {place}", rkQ_half: "Chi è l'atleta 70.3 più veloce? Classifica {place}", rkQ_finishes: "Chi ha finito più gare IRONMAN? Classifica {place}",
    rkA_time: "{name} ha il miglior tempo in archivio: {t}. La tabella riporta i primi {n} atleti.", rkA_fin: "{name} ha più gare finite in archivio: {t}. La tabella riporta i primi {n} atleti.",
    rkLead: "I migliori tempi finali dal 2017 al 2026 per gli IRONMAN e dal 2022 per i 70.3, contando solo le edizioni corse sul percorso completo. Scegli un paese, una distanza o gli atleti con più gare finite.",
    rkFull: "Distanza full", rkHalf: "70.3", rkFin: "Più gare finite", rkAll: "Tutti", rkMen: "Uomini", rkWomen: "Donne", rkCountry: "Paese", rkAllC: "Tutti i paesi", rkBest: "Miglior tempo", rkCount: "Gare finite", rkNone: "Nessun atleta per questa selezione.",
    rkNote: "Le edizioni con una frazione accorciata o annullata non contano per i migliori tempi. Qualche tempo molto veloce può comunque venire da percorsi più corti dello standard quel giorno.", rkLink: "Classifiche per paese",
    clTitle: "Rivendica un profilo atleta", clH1: "Questo profilo sei tu?", clLead: "Alcuni atleti compaiono due volte, perché i risultati arrivano da fonti che identificano le persone in modo diverso, e qualche risultato può essere finito sulla persona sbagliata. Dicci quali pagine sono tue e cosa non va: controlliamo e sistemiamo a mano.",
    clSlug: "Indirizzo della tua pagina", clOther: "Altre pagine che sei sempre tu, o risultati che non sono tuoi (uno per riga)", clEmail: "La tua email, per avvisarti quando è fatto", clNote: "Quello che ci aiuta a verificare (facoltativo)", clBtn: "Invia la richiesta",
    clDone: "Ricevuta. Controlliamo ogni richiesta a mano e ti scriviamo quando è fatto.", clErr: "Non abbiamo trovato quella pagina, oppure manca l'email. Incolla l'indirizzo completo della tua pagina.",
    clPriv: "Usiamo la tua email solo per rispondere a questa richiesta.",
  },
};
