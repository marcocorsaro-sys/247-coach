// ============================================================================
// SEO delle pagine gara: titoli e descrizioni per intento di ricerca, immagini
// di condivisione, luogo nella lingua della pagina e "fatti chiave" in forma di
// domanda e risposta (gli stessi dati vanno nella pagina e nel JSON-LD FAQPage).
// Tutto deriva da dati già pubblicati: niente numeri inventati.
// ============================================================================
import type { Metadata } from "next";
import { LANGS, LOCALE, OG_LOCALE, type Lang } from "@/lib/i18n/config";
import type { T, DictKey } from "@/lib/i18n";
import { DATA_FACET_I18N, dataFacetPath, type DataFacet } from "@/lib/site/facets";
import { DATA_UI, fillUi } from "@/lib/site/dataUi";
import { isoCurrency } from "@/lib/site/jsonld";
import { racePath, raceTitle, raceTitleSeo, type Race } from "@/lib/site/races";
import type { FactsRow } from "@/components/site/DataFacet";

const BRAND = "24/7 Coach";
export const OG_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: "24/7 Coach — triathlon race guides and AI training plans" };

/** Open Graph e Twitter completi: una pagina che dichiara openGraph perde l'immagine ereditata dal layout. */
export function social(o: { title: string; description?: string | null; url: string; lang: Lang; type?: "website" | "article"; image?: { url: string; alt: string } }): Pick<Metadata, "openGraph" | "twitter"> {
  const description = o.description ? clip(o.description, 200) : undefined;
  const img = o.image ? { ...OG_IMAGE, ...o.image } : OG_IMAGE;
  return {
    openGraph: { title: o.title, description, url: o.url, type: o.type ?? "website", locale: OG_LOCALE[o.lang], siteName: BRAND, images: [img] },
    twitter: { card: "summary_large_image", title: o.title, description, images: [{ url: img.url, alt: img.alt }] },
  };
}
/** Immagine di condivisione generata per la gara (app/[lang]/[section]/[slug]/og). */
export const raceOgImage = (r: Pick<Race, "series" | "distance" | "slug" | "name" | "race_date">, lang: Lang) => ({ url: `${racePath(r, lang)}/og`, alt: `${raceName(r)} ${r.race_date?.slice(0, 4) ?? ""}`.trim() });

/** Solo i campi che servono a elenco, ricerca e advisor nel browser: i testi lunghi della scheda non vengono serializzati nella pagina. */
export function slimRace(r: Race): Race {
  const rich = Boolean(r.intro && r.legs && r.splits);
  return { ...r, intro: rich ? "1" : null, legs: rich ? {} : null, splits: rich ? [] : null, kpis: null, profile: null, demands: null, tips: null, logistics: null, faq: null };
}

/** Aggiunge il marchio solo se il titolo resta leggibile nei risultati di ricerca. */
export function brandTitle(title: string): string {
  return title.length <= 52 ? `${title} · ${BRAND}` : title;
}

/** Taglia a parola intera, con puntini. */
export function clip(s: string | null | undefined, max: number): string {
  const x = (s ?? "").replace(/\s+/g, " ").trim();
  if (x.length <= max) return x;
  return `${x.slice(0, max - 1).replace(/[\s,;:·(–-]+\S*$/, "")}…`;
}

/** hreflang per le pagine tradotte in tutte le lingue dall'interfaccia (home, elenco gare, calcolatore). */
export function allLangAlternates(lang: Lang, pathFor: (l: Lang) => string): NonNullable<Metadata["alternates"]> {
  return { canonical: pathFor(lang), languages: { ...Object.fromEntries(LANGS.map((l) => [l, pathFor(l)])), "x-default": pathFor("en") } };
}

// ---------------------------------------------------------------- nomi e luoghi
/** "Ironman 70.3 Italy Emilia-Romagna 70.3" → "Ironman 70.3 Italy Emilia-Romagna". */
const dedupe = (s: string) => s.replace(/(70\.3\s+){2,}/g, "70.3 ").replace(/(70\.3 .*?)\s+70\.3(?=$| \()/, "$1");
export const raceName = (r: Pick<Race, "series" | "distance" | "name">) => dedupe(raceTitle(r));
/**
 * Nome per i titoli, con la località tra parentesi se il nome non la contiene. La città del catalogo
 * è in italiano ("Copenaghen"): fuori dall'italiano si usa la località geocodificata, se c'è.
 */
export function raceNameSeo(r: Pick<Race, "series" | "distance" | "name" | "city">, lang: Lang = "it", geoLabel?: string | null): string {
  const city = lang === "it" ? r.city : (geoLabel ?? "").split(",")[0].trim() || null;
  return dedupe(raceTitleSeo({ ...r, city }));
}

// Il paese nel catalogo è scritto in italiano o in inglese: lo riportiamo al codice ISO.
const ISO: Record<string, string> = {
  argentina: "AR", australia: "AU", austria: "AT", bahrain: "BH", belgium: "BE", belgio: "BE", brazil: "BR", brasile: "BR", canada: "CA", chile: "CL", cile: "CL",
  china: "CN", cina: "CN", "chinese taipei": "TW", taiwan: "TW", colombia: "CO", croatia: "HR", croazia: "HR", "czech republic": "CZ", czechia: "CZ", "repubblica ceca": "CZ",
  denmark: "DK", danimarca: "DK", ecuador: "EC", egypt: "EG", egitto: "EG", "el salvador": "SV", estonia: "EE", finland: "FI", finlandia: "FI", france: "FR", francia: "FR",
  germany: "DE", germania: "DE", greece: "GR", grecia: "GR", hungary: "HU", ungheria: "HU", india: "IN", indonesia: "ID", ireland: "IE", irlanda: "IE", israel: "IL", israele: "IL",
  italy: "IT", italia: "IT", japan: "JP", giappone: "JP", kazakhstan: "KZ", luxembourg: "LU", lussemburgo: "LU", malaysia: "MY", malesia: "MY", mexico: "MX", messico: "MX",
  morocco: "MA", marocco: "MA", netherlands: "NL", "paesi bassi": "NL", olanda: "NL", "new zealand": "NZ", "nuova zelanda": "NZ", norway: "NO", norvegia: "NO", oman: "OM",
  panama: "PA", paraguay: "PY", peru: "PE", "perù": "PE", philippines: "PH", filippine: "PH", poland: "PL", polonia: "PL", portugal: "PT", portogallo: "PT",
  "puerto rico": "PR", "porto rico": "PR", qatar: "QA", romania: "RO", singapore: "SG", slovenia: "SI", "south africa": "ZA", sudafrica: "ZA", "south korea": "KR", "corea del sud": "KR",
  spain: "ES", spagna: "ES", "sri lanka": "LK", sweden: "SE", svezia: "SE", switzerland: "CH", svizzera: "CH", thailand: "TH", thailandia: "TH", "türkiye": "TR", turkey: "TR", turchia: "TR",
  "united arab emirates": "AE", "emirati arabi uniti": "AE", "united kingdom": "GB", "regno unito": "GB", "united states": "US", "stati uniti": "US", usa: "US", uruguay: "UY", vietnam: "VN",
};
export function countryIso(name: string | null | undefined): string | null {
  return name ? ISO[name.trim().toLowerCase()] ?? null : null;
}
/** Nome del paese nella lingua della pagina (se il paese non è riconosciuto resta com'è). */
export function countryName(name: string | null | undefined, lang: Lang): string {
  const iso = countryIso(name);
  if (!iso) return name ?? "";
  try { return new Intl.DisplayNames([LOCALE[lang]], { type: "region" }).of(iso) ?? name ?? ""; } catch { return name ?? ""; }
}
/**
 * Luogo della gara. In italiano dal catalogo (città, regione, paese). Nelle altre lingue città e
 * regione del catalogo sono in italiano ("Nizza", "Isole Canarie"): usiamo la località geocodificata
 * (nomi internazionali) e il paese tradotto.
 */
export function racePlace(r: Pick<Race, "city" | "region" | "country">, lang: Lang, geoLabel?: string | null): { locality: string | null; country: string; label: string } {
  const country = countryName(r.country, lang);
  if (lang === "it") return { locality: r.city, country, label: [r.city, r.region, country].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(", ") };
  const locality = (geoLabel ?? "").split(",")[0].trim() || null;
  return { locality, country, label: [locality, country].filter(Boolean).join(", ") };
}

// ---------------------------------------------------------------- testi nelle 12 lingue
// {race} = "Ironman Lanzarote", {year} = anno dell'edizione, {n} = numero di gare
type Txt = { when: string; dist: string; water: string; weather: string; start: string; cutoff: string; reg: string; times: string; listTitle: string; listDesc: string; homeTitle: string };
export const SEO_TXT: Record<Lang, Txt> = {
  en: {
    when: "When and where is {race} {year}?", dist: "How long is the {race} course?", water: "What is the water temperature at {race}?", weather: "What is the weather like on race day at {race}?",
    start: "What time does {race} start?", cutoff: "What are the cut-off times at {race}?", reg: "Is registration for {race} open, and how much does it cost?", times: "How long does it take to finish {race}?",
    listTitle: "Ironman and 70.3 races {year}: dates, courses, weather and results",
    listDesc: "All {n} Ironman and Ironman 70.3 races on the {year} calendar: dates, venues, bike elevation, water type, course guides leg by leg, race-day weather and results. Independent guide.",
    homeTitle: "Ironman & 70.3 race guide and AI triathlon coach",
  },
  it: {
    when: "Quando e dove si corre {race} {year}?", dist: "Quanto è lungo il percorso di {race}?", water: "Qual è la temperatura dell'acqua a {race}?", weather: "Che tempo fa il giorno della gara a {race}?",
    start: "A che ora parte {race}?", cutoff: "Quali sono i tempi massimi di {race}?", reg: "Le iscrizioni a {race} sono aperte e quanto costano?", times: "Quanto tempo serve per finire {race}?",
    listTitle: "Gare Ironman e 70.3 {year}: date, percorsi, meteo e risultati",
    listDesc: "Tutte le {n} gare Ironman e Ironman 70.3 del calendario {year}: date, località, dislivello bici, tipo di acqua, percorsi frazione per frazione, meteo del giorno gara e risultati. Guida indipendente.",
    homeTitle: "Guida alle gare Ironman e 70.3 e coach AI per il triathlon",
  },
  de: {
    when: "Wann und wo findet der {race} {year} statt?", dist: "Wie lang ist die Strecke beim {race}?", water: "Wie warm ist das Wasser beim {race}?", weather: "Wie ist das Wetter am Renntag beim {race}?",
    start: "Um wie viel Uhr startet der {race}?", cutoff: "Welche Zeitlimits gelten beim {race}?", reg: "Ist die Anmeldung zum {race} offen und was kostet sie?", times: "Wie lange braucht man für den {race}?",
    listTitle: "Ironman- und 70.3-Rennen {year}: Termine, Strecken, Wetter und Ergebnisse",
    listDesc: "Alle {n} Ironman- und Ironman-70.3-Rennen im Kalender {year}: Termine, Orte, Höhenmeter auf dem Rad, Gewässer, Streckenguides, Wetter am Renntag und Ergebnisse. Unabhängiger Guide.",
    homeTitle: "Ironman- & 70.3-Rennguide und KI-Triathlon-Coach",
  },
  fr: {
    when: "Quand et où a lieu l'{race} {year} ?", dist: "Quelle est la longueur du parcours de l'{race} ?", water: "Quelle est la température de l'eau à l'{race} ?", weather: "Quel temps fait-il le jour de la course à l'{race} ?",
    start: "À quelle heure part l'{race} ?", cutoff: "Quelles sont les barrières horaires de l'{race} ?", reg: "Les inscriptions à l'{race} sont-elles ouvertes et combien coûtent-elles ?", times: "Combien de temps faut-il pour finir l'{race} ?",
    listTitle: "Courses Ironman et 70.3 {year} : dates, parcours, météo et résultats",
    listDesc: "Les {n} courses Ironman et Ironman 70.3 du calendrier {year} : dates, lieux, dénivelé vélo, type d'eau, parcours discipline par discipline, météo du jour de course et résultats. Guide indépendant.",
    homeTitle: "Guide des courses Ironman et 70.3 et coach IA de triathlon",
  },
  es: {
    when: "¿Cuándo y dónde se celebra el {race} {year}?", dist: "¿Cuánto mide el recorrido del {race}?", water: "¿Cuál es la temperatura del agua en el {race}?", weather: "¿Qué tiempo hace el día de la carrera en el {race}?",
    start: "¿A qué hora empieza el {race}?", cutoff: "¿Cuáles son los tiempos de corte del {race}?", reg: "¿Están abiertas las inscripciones del {race} y cuánto cuestan?", times: "¿Cuánto se tarda en terminar el {race}?",
    listTitle: "Carreras Ironman y 70.3 {year}: fechas, recorridos, clima y resultados",
    listDesc: "Las {n} carreras Ironman e Ironman 70.3 del calendario {year}: fechas, sedes, desnivel de la bici, tipo de agua, recorridos segmento a segmento, clima del día de carrera y resultados. Guía independiente.",
    homeTitle: "Guía de carreras Ironman y 70.3 y entrenador IA de triatlón",
  },
  pt: {
    when: "Quando e onde se realiza o {race} {year}?", dist: "Qual é a distância do percurso do {race}?", water: "Qual é a temperatura da água no {race}?", weather: "Como é o tempo no dia da prova no {race}?",
    start: "A que horas começa o {race}?", cutoff: "Quais são os tempos de corte do {race}?", reg: "As inscrições para o {race} estão abertas e quanto custam?", times: "Quanto tempo demora a terminar o {race}?",
    listTitle: "Provas Ironman e 70.3 {year}: datas, percursos, clima e resultados",
    listDesc: "As {n} provas Ironman e Ironman 70.3 do calendário {year}: datas, locais, desnível do ciclismo, tipo de água, percursos segmento a segmento, clima no dia da prova e resultados. Guia independente.",
    homeTitle: "Guia de provas Ironman e 70.3 e treinador IA de triatlo",
  },
  nl: {
    when: "Wanneer en waar is {race} {year}?", dist: "Hoe lang is het parcours van {race}?", water: "Wat is de watertemperatuur bij {race}?", weather: "Wat voor weer is het op de wedstrijddag van {race}?",
    start: "Hoe laat start {race}?", cutoff: "Wat zijn de tijdslimieten van {race}?", reg: "Is de inschrijving voor {race} open en wat kost het?", times: "Hoe lang doe je over {race}?",
    listTitle: "Ironman- en 70.3-wedstrijden {year}: data, parcoursen, weer en uitslagen",
    listDesc: "Alle {n} Ironman- en Ironman 70.3-wedstrijden van de kalender {year}: data, locaties, hoogtemeters op de fiets, type water, parcoursgidsen per onderdeel, weer op de wedstrijddag en uitslagen. Onafhankelijke gids.",
    homeTitle: "Ironman- en 70.3-wedstrijdgids en AI-triatloncoach",
  },
  da: {
    when: "Hvornår og hvor afholdes {race} {year}?", dist: "Hvor lang er ruten ved {race}?", water: "Hvad er vandtemperaturen ved {race}?", weather: "Hvordan er vejret på løbsdagen ved {race}?",
    start: "Hvornår starter {race}?", cutoff: "Hvad er tidsgrænserne ved {race}?", reg: "Er tilmeldingen til {race} åben, og hvad koster det?", times: "Hvor lang tid tager det at gennemføre {race}?",
    listTitle: "Ironman- og 70.3-løb {year}: datoer, ruter, vejr og resultater",
    listDesc: "Alle {n} Ironman- og Ironman 70.3-løb i kalenderen {year}: datoer, steder, højdemeter på cyklen, vandtype, ruteguides disciplin for disciplin, vejr på løbsdagen og resultater. Uafhængig guide.",
    homeTitle: "Guide til Ironman- og 70.3-løb og AI-triatloncoach",
  },
  sv: {
    when: "När och var går {race} {year}?", dist: "Hur lång är banan på {race}?", water: "Vad är vattentemperaturen på {race}?", weather: "Hur är vädret på tävlingsdagen på {race}?",
    start: "Vilken tid startar {race}?", cutoff: "Vilka är tidsgränserna på {race}?", reg: "Är anmälan till {race} öppen och vad kostar den?", times: "Hur lång tid tar det att genomföra {race}?",
    listTitle: "Ironman- och 70.3-lopp {year}: datum, banor, väder och resultat",
    listDesc: "Alla {n} Ironman- och Ironman 70.3-lopp i kalendern {year}: datum, platser, höjdmeter på cykeln, vattentyp, banguider gren för gren, väder på tävlingsdagen och resultat. Oberoende guide.",
    homeTitle: "Guide till Ironman- och 70.3-lopp och AI-triathloncoach",
  },
  no: {
    when: "Når og hvor arrangeres {race} {year}?", dist: "Hvor lang er løypa i {race}?", water: "Hva er vanntemperaturen i {race}?", weather: "Hvordan er været på konkurransedagen i {race}?",
    start: "Når starter {race}?", cutoff: "Hva er tidsgrensene i {race}?", reg: "Er påmeldingen til {race} åpen, og hva koster den?", times: "Hvor lang tid tar det å fullføre {race}?",
    listTitle: "Ironman- og 70.3-løp {year}: datoer, traseer, vær og resultater",
    listDesc: "Alle {n} Ironman- og Ironman 70.3-løp i kalenderen {year}: datoer, steder, høydemeter på sykkelen, vanntype, løypeguider øvelse for øvelse, vær på konkurransedagen og resultater. Uavhengig guide.",
    homeTitle: "Guide til Ironman- og 70.3-løp og AI-triatloncoach",
  },
  fi: {
    when: "Milloin ja missä {race} {year} järjestetään?", dist: "Kuinka pitkä {race} -reitti on?", water: "Mikä on veden lämpötila {race} -kisassa?", weather: "Millainen sää on kisapäivänä {race} -kisassa?",
    start: "Mihin aikaan {race} alkaa?", cutoff: "Mitkä ovat {race} -kisan aikarajat?", reg: "Onko ilmoittautuminen {race} -kisaan auki ja paljonko se maksaa?", times: "Kuinka kauan {race} -kisan suorittaminen kestää?",
    listTitle: "Ironman- ja 70.3-kisat {year}: päivämäärät, reitit, sää ja tulokset",
    listDesc: "Kaikki {n} Ironman- ja Ironman 70.3 -kisaa kalenterissa {year}: päivämäärät, paikat, pyöräreitin nousumetrit, vesistö, reittioppaat laji kerrallaan, kisapäivän sää ja tulokset. Riippumaton opas.",
    homeTitle: "Ironman- ja 70.3-kisaopas ja tekoälyvalmentaja triathloniin",
  },
  pl: {
    when: "Kiedy i gdzie odbywa się {race} {year}?", dist: "Jak długa jest trasa {race}?", water: "Jaka jest temperatura wody na {race}?", weather: "Jaka jest pogoda w dniu zawodów {race}?",
    start: "O której godzinie startuje {race}?", cutoff: "Jakie są limity czasu na {race}?", reg: "Czy zapisy na {race} są otwarte i ile kosztują?", times: "Ile czasu zajmuje ukończenie {race}?",
    listTitle: "Zawody Ironman i 70.3 {year}: terminy, trasy, pogoda i wyniki",
    listDesc: "Wszystkie {n} zawodów Ironman i Ironman 70.3 z kalendarza {year}: terminy, miejsca, przewyższenia na rowerze, rodzaj akwenu, przewodniki po trasach etap po etapie, pogoda w dniu zawodów i wyniki. Niezależny przewodnik.",
    homeTitle: "Przewodnik po zawodach Ironman i 70.3 oraz trener AI triathlonu",
  },
};

/** Anno della stagione mostrata: quello con più gare ancora da correre. */
export function seasonYearOf(races: { race_date: string | null }[]): string {
  const today = new Date().toISOString().slice(0, 10), n = new Map<string, number>();
  for (const r of races) if (r.race_date && r.race_date >= today) { const y = r.race_date.slice(0, 4); n.set(y, (n.get(y) ?? 0) + 1); }
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? String(new Date().getFullYear() + 1);
}

// ---------------------------------------------------------------- scheda gara: titolo e descrizione
const num = (n: number | null | undefined, lang: Lang) => (n == null ? "" : Number(n).toLocaleString(LOCALE[lang], { maximumFractionDigits: 1 }));
const dayLong = (d: string | null, lang: Lang) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString(LOCALE[lang], { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "");
// in tedesco i sostantivi restano maiuscoli
const low = (s: string, lang: Lang) => (lang === "de" ? s : s.toLocaleLowerCase(LOCALE[lang]));

/**
 * Titolo della scheda: "Ironman Lanzarote (Tías) 2027: course, weather & water, results".
 * Nomina solo ciò che la pagina ha davvero (meteo, risultati, tempi massimi, iscrizione).
 */
export function raceMetaTitle(r: Race, lang: Lang, t: T, has: DataFacet[], geoLabel?: string | null): string {
  const y = r.race_date?.slice(0, 4) ?? "";
  const head = `${raceNameSeo(r, lang, geoLabel)} ${y}`.trim();
  const parts = [low(t("race.courseKicker"), lang), ...(["weather", "results", "cutoffs", "registration"] as DataFacet[]).filter((f) => has.includes(f)).map((f) => low(DATA_FACET_I18N[lang][f].label, lang))];
  let out = `${head}: ${parts[0]}`;
  for (const p of parts.slice(1)) { if (`${out}, ${p}`.length > 64) break; out = `${out}, ${p}`; }
  return out;
}

/** Descrizione: prima i fatti (data, luogo, distanze, dislivello), poi il carattere della gara. */
export function raceMetaDesc(r: Race, lang: Lang, t: T, geoLabel?: string | null): string {
  const place = racePlace(r, lang, geoLabel).label;
  const legs = [
    r.swim_km != null ? `${t("leg.swim")} ${num(r.swim_km, lang)} km` : "",
    r.bike_km != null ? `${t("leg.bike")} ${num(r.bike_km, lang)} km${r.bike_dplus_m != null ? ` (${r.bike_dplus_m.toLocaleString(LOCALE[lang])} m D+)` : ""}` : "",
    r.run_km != null ? `${t("leg.run")} ${num(r.run_km, lang)} km` : "",
  ].filter(Boolean).map((x, i) => (i ? x.toLocaleLowerCase(LOCALE[lang]).replace("d+", "D+") : x)).join(", ");
  const head = [[dayLong(r.race_date, lang), place].filter(Boolean).join(", "), legs].filter(Boolean).join(". ");
  return clip(`${head}. ${r.tagline ?? r.intro ?? ""}`, 160);
}

// ---------------------------------------------------------------- fatti chiave (domanda e risposta)
export type KeyFact = { id: "when" | "dist" | "water" | "weather" | "start" | "cutoff" | "reg" | "times"; q: string; a: string; note?: string; href?: string; more?: string };

const money = (p: number, cur: string | null, lang: Lang) => {
  const c = isoCurrency(cur);
  try { return c ? new Intl.NumberFormat(LOCALE[lang], { style: "currency", currency: c, maximumFractionDigits: 0 }).format(p) : `${Math.round(p)} ${cur ?? ""}`.trim(); } catch { return `${Math.round(p)} ${cur ?? ""}`.trim(); }
};

/**
 * Le risposte brevi che si cercano su una gara, dai dati pubblicati: data e luogo, distanze,
 * temperatura dell'acqua, meteo storico, orari, tempi massimi, iscrizione, tempi di arrivo.
 * Ogni voce compare solo se il dato esiste; `have` sono le pagine dati della gara (per il link).
 */
export function raceKeyFacts(r: Race, lang: Lang, t: T, facts: FactsRow | null, have: DataFacet[]): KeyFact[] {
  const x = SEO_TXT[lang], u = DATA_UI[lang], rp = racePath(r, lang);
  const name = raceName(r), year = r.race_date?.slice(0, 4) ?? "";
  const q = (tpl: string) => tpl.replace(/\{race\}/g, name).replace(/\{year\}/g, year).replace(/\s+/g, " ").replace(/ \?/g, lang === "fr" ? " ?" : "?").trim();
  const link = (f: DataFacet) => (have.includes(f) ? { href: dataFacetPath(rp, lang, f), more: DATA_FACET_I18N[lang][f].label } : {});
  const n1 = (v: number | null | undefined) => num(v, lang);
  const o = facts?.official ?? null, c = facts?.climate ?? null, w = facts?.water ?? null, res = facts?.results ?? null;
  const out: KeyFact[] = [];

  if (r.race_date) out.push({ id: "when", q: q(x.when), a: `${dayLong(r.race_date, lang)}${r.date_confirmed ? "" : ` ${t("race.tbc")}`} · ${racePlace(r, lang, facts?.geo_label).label}` });

  const legs = [
    r.swim_km != null ? `${t("leg.swim")} ${n1(r.swim_km)} km${r.water_type ? ` (${t(`water.${r.water_type}` as DictKey)})` : ""}` : "",
    r.bike_km != null ? `${t("leg.bike")} ${n1(r.bike_km)} km${r.bike_dplus_m != null ? `, ${r.bike_dplus_m.toLocaleString(LOCALE[lang])} m D+` : ""}` : "",
    r.run_km != null ? `${t("leg.run")} ${n1(r.run_km)} km${r.run_flat == null ? "" : ` (${r.run_flat ? t("card.flatRun") : t("card.hillyRun")})`}` : "",
  ].filter(Boolean);
  if (legs.length) {
    const total = (r.swim_km ?? 0) + (r.bike_km ?? 0) + (r.run_km ?? 0);
    out.push({ id: "dist", q: q(x.dist), a: `${legs.join(" · ")}${legs.length === 3 ? ` · ${t("race.total")} ${n1(total)} km` : ""}` });
  }

  const ot = o?.temps ?? null;
  if (w) out.push({ id: "water", q: q(x.water), a: `${n1(w.avg_c)} °C (${n1(w.min_c)}–${n1(w.max_c)} °C)${ot?.water_c != null ? ` · ${u.officialTemps}: ${n1(ot.water_c)} °C` : ""}`, note: fillUi(u.waterNote, { years: [...w.years].sort().join(", ") }), ...link("weather") });
  else if (ot?.water_c != null) out.push({ id: "water", q: q(x.water), a: `${n1(ot.water_c)} °C`, note: u.officialTemps, ...link("weather") });

  if (c) out.push({
    id: "weather", q: q(x.weather),
    a: [`${u.airMax} ${n1(c.tmax_avg)} °C`, `${u.airMin} ${n1(c.tmin_avg)} °C`, `${u.rainDays} ${c.rain_days_pct}%`, `${u.wind} ${c.wind_avg_kmh} km/h`, `${u.gusts} ${c.gust_avg_kmh} km/h`].join(" · "),
    note: fillUi(u.climateNote, { w: c.window_days, n: c.years }), ...link("weather"),
  });

  if (o?.start_times?.length) out.push({ id: "start", q: q(x.start), a: o.start_times.slice(0, 4).map((s) => `${s.label}: ${s.time}`).join(" · "), ...link("cutoffs") });
  if (o?.cutoffs?.length) out.push({ id: "cutoff", q: q(x.cutoff), a: o.cutoffs.slice(0, 5).map((s) => `${s.name}: ${s.time}`).join(" · "), ...link("cutoffs") });

  if (o?.status) {
    const tiers = (o.price_tiers ?? []).filter((p) => p.price != null);
    const cheapest = tiers.length ? tiers.reduce((a, b) => (b.price! < a.price! ? b : a)) : null;
    out.push({ id: "reg", q: q(x.reg), a: [`${u.status}: ${o.status}`, cheapest ? `${u.prices}: ${money(cheapest.price!, cheapest.currency, lang)}` : "", o.opens_at ? `${u.opens}: ${o.opens_at}` : ""].filter(Boolean).join(" · "), ...link("registration") });
  }

  if (res && (res.median.M || res.median.F)) out.push({
    id: "times", q: q(x.times),
    a: [res.median.M ? `${u.median} ${u.men}: ${res.median.M}` : "", res.median.F ? `${u.median} ${u.women}: ${res.median.F}` : "", res.finishers ? `${u.finishers}: ${res.finishers.toLocaleString(LOCALE[lang])}` : ""].filter(Boolean).join(" · "),
    note: fillUi(u.resultsNote, { year: res.year }), ...link("results"),
  });
  return out;
}

/** Le stesse voci come domande e risposte per il JSON-LD FAQPage. */
export const keyFactsFaq = (facts: KeyFact[]) => facts.map((f) => ({ q: f.q, a: f.note ? `${f.a}. ${f.note}` : f.a }));
