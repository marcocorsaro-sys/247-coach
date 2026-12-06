// ============================================================================
// Pagine hub del catalogo gare (per paese, continente, mese, distanza, liste):
// la parte leggera e senza dipendenze, usabile anche nei componenti client.
// URL: /en/ironman-races/italy · /it/gare-ironman/italia. Il segmento è statico
// e diverso da RACES_SEG, così non entra in app/[lang]/[section].
// I testi degli hub esistono in inglese, italiano, tedesco, francese e spagnolo: nelle altre lingue l'hub non
// viene generato (stessa regola di lib/site/seoLangs: si indicizza solo ciò che
// è davvero localizzato) e i link puntano alla versione inglese.
// Slug e nomi dei paesi sono scritti qui a mano, non presi da Intl: un cambio
// di versione ICU non deve cambiare gli URL.
// ============================================================================
import type { Lang } from "@/lib/i18n/config";

export type HubLang = "en" | "it" | "de" | "fr" | "es";
export const HUB_LANGS: HubLang[] = ["en", "it", "de", "fr", "es"];
export const HUB_SEG: Record<HubLang, string> = { en: "ironman-races", it: "gare-ironman", de: "ironman-rennen", fr: "courses-ironman", es: "carreras-ironman" };
export const hubLang = (l: Lang | string): HubLang => ((HUB_LANGS as string[]).includes(l) ? (l as HubLang) : "en");
export const hubsPath = (l: Lang | string) => `/${hubLang(l)}/${HUB_SEG[hubLang(l)]}`;
export const hubPath = (l: Lang | string, slug: string) => `${hubsPath(l)}/${slug}`;
/** Un hub esiste solo con almeno tre gare: sotto è una pagina vuota o un doppione. */
export const HUB_MIN = 3;

const norm = (s: string) => s.normalize("NFC").trim().toLowerCase();
/** Slug senza accenti; le vocali con dieresi e la ß tedesche diventano ae, oe, ue, ss ("Österreich" → "oesterreich"). */
export const slugify = (s: string, l?: HubLang) =>
  (l === "de" ? s.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue").replace(/ß/g, "ss") : s)
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export type Cont = "eu" | "na" | "sa" | "as" | "oc" | "af";
export const CONTS: Cont[] = ["eu", "na", "sa", "as", "oc", "af"];
type Named = Record<HubLang, { name: string; in: string; slug: string }>;
const PREP: Record<HubLang, string> = { en: "in", it: "in", de: "in", fr: "en", es: "en" };
const named = (names: Record<HubLang, string>, ins: Partial<Record<HubLang, string>> = {}): Named =>
  Object.fromEntries(HUB_LANGS.map((l) => [l, { name: names[l], in: ins[l] ?? `${PREP[l]} ${names[l]}`, slug: slugify(names[l], l) }])) as Named;
export const CONT: Record<Cont, Named> = {
  eu: named({ en: "Europe", it: "Europa", de: "Europa", fr: "Europe", es: "Europa" }),
  na: named({ en: "North America", it: "Nord America", de: "Nordamerika", fr: "Amérique du Nord", es: "Norteamérica" }),
  sa: named({ en: "South America", it: "Sud America", de: "Südamerika", fr: "Amérique du Sud", es: "Sudamérica" }),
  as: named({ en: "Asia", it: "Asia", de: "Asien", fr: "Asie", es: "Asia" }),
  oc: named({ en: "Oceania", it: "Oceania", de: "Ozeanien", fr: "Océanie", es: "Oceanía" }),
  af: named({ en: "Africa", it: "Africa", de: "Afrika", fr: "Afrique", es: "África" }),
};

// [codice ISO, continente, inglese, italiano, tedesco, francese con la preposizione ("au Portugal"), spagnolo,
//  "in …" quando non basta la preposizione semplice, altri nomi con cui il paese compare nel catalogo]
// La Turchia sta con l'Europa, come nel calendario regionale delle gare.
type Row = [string, Cont, string, string, string, string, string, Partial<Record<HubLang, string>>?, string[]?];
const ROWS: Row[] = [
  ["IT", "eu", "Italy", "Italia", "Italien", "en Italie", "Italia"], ["FR", "eu", "France", "Francia", "Frankreich", "en France", "Francia"],
  ["DE", "eu", "Germany", "Germania", "Deutschland", "en Allemagne", "Alemania"], ["ES", "eu", "Spain", "Spagna", "Spanien", "en Espagne", "España"],
  ["PT", "eu", "Portugal", "Portogallo", "Portugal", "au Portugal", "Portugal"],
  ["GB", "eu", "United Kingdom", "Regno Unito", "Großbritannien", "au Royaume-Uni", "Reino Unido", { en: "in the United Kingdom", it: "nel Regno Unito", es: "en el Reino Unido" }, ["uk", "great britain", "gran bretagna", "england", "wales", "scotland", "vereinigtes königreich"]],
  ["AT", "eu", "Austria", "Austria", "Österreich", "en Autriche", "Austria"], ["CH", "eu", "Switzerland", "Svizzera", "Schweiz", "en Suisse", "Suiza", { de: "in der Schweiz" }],
  ["DK", "eu", "Denmark", "Danimarca", "Dänemark", "au Danemark", "Dinamarca"], ["SE", "eu", "Sweden", "Svezia", "Schweden", "en Suède", "Suecia"],
  ["EE", "eu", "Estonia", "Estonia", "Estland", "en Estonie", "Estonia"], ["HR", "eu", "Croatia", "Croazia", "Kroatien", "en Croatie", "Croacia"],
  ["RO", "eu", "Romania", "Romania", "Rumänien", "en Roumanie", "Rumanía"], ["BE", "eu", "Belgium", "Belgio", "Belgien", "en Belgique", "Bélgica"],
  ["NL", "eu", "Netherlands", "Paesi Bassi", "Niederlande", "aux Pays-Bas", "Países Bajos", { en: "in the Netherlands", it: "nei Paesi Bassi", de: "in den Niederlanden", es: "en los Países Bajos" }, ["olanda", "the netherlands", "holland"]],
  ["LU", "eu", "Luxembourg", "Lussemburgo", "Luxemburg", "au Luxembourg", "Luxemburgo"],
  ["TR", "eu", "Turkey", "Turchia", "Türkei", "en Turquie", "Turquía", { de: "in der Türkei" }, ["türkiye", "turkiye"]],
  ["IE", "eu", "Ireland", "Irlanda", "Irland", "en Irlande", "Irlanda"], ["FI", "eu", "Finland", "Finlandia", "Finnland", "en Finlande", "Finlandia"],
  ["NO", "eu", "Norway", "Norvegia", "Norwegen", "en Norvège", "Noruega"], ["PL", "eu", "Poland", "Polonia", "Polen", "en Pologne", "Polonia"],
  ["GR", "eu", "Greece", "Grecia", "Griechenland", "en Grèce", "Grecia"], ["SI", "eu", "Slovenia", "Slovenia", "Slowenien", "en Slovénie", "Eslovenia"],
  ["HU", "eu", "Hungary", "Ungheria", "Ungarn", "en Hongrie", "Hungría"], ["CZ", "eu", "Czechia", "Repubblica Ceca", "Tschechien", "en Tchéquie", "Chequia", undefined, ["czech republic"]],
  ["US", "na", "United States", "Stati Uniti", "USA", "aux États-Unis", "Estados Unidos", { en: "in the United States", it: "negli Stati Uniti", de: "in den USA" }, ["united states of america", "u.s.a.", "us", "vereinigte staaten"]],
  ["CA", "na", "Canada", "Canada", "Kanada", "au Canada", "Canadá"], ["MX", "na", "Mexico", "Messico", "Mexiko", "au Mexique", "México"],
  ["PR", "na", "Puerto Rico", "Porto Rico", "Puerto Rico", "à Porto Rico", "Puerto Rico", { it: "a Porto Rico", de: "auf Puerto Rico" }],
  ["SV", "na", "El Salvador", "El Salvador", "El Salvador", "au Salvador", "El Salvador"], ["PA", "na", "Panama", "Panama", "Panama", "au Panama", "Panamá", { it: "a Panama" }],
  ["CR", "na", "Costa Rica", "Costa Rica", "Costa Rica", "au Costa Rica", "Costa Rica"],
  ["DO", "na", "Dominican Republic", "Repubblica Dominicana", "Dominikanische Republik", "en République dominicaine", "República Dominicana", { en: "in the Dominican Republic", it: "nella Repubblica Dominicana", de: "in der Dominikanischen Republik", es: "en la República Dominicana" }],
  ["BR", "sa", "Brazil", "Brasile", "Brasilien", "au Brésil", "Brasil"], ["CL", "sa", "Chile", "Cile", "Chile", "au Chili", "Chile"],
  ["AR", "sa", "Argentina", "Argentina", "Argentinien", "en Argentine", "Argentina"], ["CO", "sa", "Colombia", "Colombia", "Kolumbien", "en Colombie", "Colombia"],
  ["PY", "sa", "Paraguay", "Paraguay", "Paraguay", "au Paraguay", "Paraguay"], ["EC", "sa", "Ecuador", "Ecuador", "Ecuador", "en Équateur", "Ecuador"],
  ["PE", "sa", "Peru", "Perù", "Peru", "au Pérou", "Perú"], ["UY", "sa", "Uruguay", "Uruguay", "Uruguay", "en Uruguay", "Uruguay"],
  ["PH", "as", "Philippines", "Filippine", "Philippinen", "aux Philippines", "Filipinas", { en: "in the Philippines", it: "nelle Filippine", de: "auf den Philippinen" }],
  ["MY", "as", "Malaysia", "Malesia", "Malaysia", "en Malaisie", "Malasia"], ["VN", "as", "Vietnam", "Vietnam", "Vietnam", "au Vietnam", "Vietnam"],
  ["OM", "as", "Oman", "Oman", "Oman", "à Oman", "Omán", { de: "im Oman" }],
  ["TW", "as", "Chinese Taipei", "Taipei Cinese", "Chinesisch Taipeh", "au Taipei chinois", "China Taipéi", { it: "a Taipei Cinese" }, ["taiwan"]],
  ["IN", "as", "India", "India", "Indien", "en Inde", "India"], ["JP", "as", "Japan", "Giappone", "Japan", "au Japon", "Japón"],
  ["QA", "as", "Qatar", "Qatar", "Katar", "au Qatar", "Catar"], ["CN", "as", "China", "Cina", "China", "en Chine", "China"],
  ["LK", "as", "Sri Lanka", "Sri Lanka", "Sri Lanka", "au Sri Lanka", "Sri Lanka"], ["BH", "as", "Bahrain", "Bahrein", "Bahrain", "à Bahreïn", "Baréin"],
  ["KR", "as", "South Korea", "Corea del Sud", "Südkorea", "en Corée du Sud", "Corea del Sur"], ["TH", "as", "Thailand", "Thailandia", "Thailand", "en Thaïlande", "Tailandia"],
  ["ID", "as", "Indonesia", "Indonesia", "Indonesien", "en Indonésie", "Indonesia"], ["SG", "as", "Singapore", "Singapore", "Singapur", "à Singapour", "Singapur", { it: "a Singapore" }],
  ["AE", "as", "United Arab Emirates", "Emirati Arabi Uniti", "Vereinigte Arabische Emirate", "aux Émirats arabes unis", "Emiratos Árabes Unidos", { en: "in the United Arab Emirates", it: "negli Emirati Arabi Uniti", de: "in den Vereinigten Arabischen Emiraten", es: "en los Emiratos Árabes Unidos" }, ["uae"]],
  ["IL", "as", "Israel", "Israele", "Israel", "en Israël", "Israel"], ["KZ", "as", "Kazakhstan", "Kazakistan", "Kasachstan", "au Kazakhstan", "Kazajistán"],
  ["AU", "oc", "Australia", "Australia", "Australien", "en Australie", "Australia"], ["NZ", "oc", "New Zealand", "Nuova Zelanda", "Neuseeland", "en Nouvelle-Zélande", "Nueva Zelanda"],
  ["ZA", "af", "South Africa", "Sudafrica", "Südafrika", "en Afrique du Sud", "Sudáfrica", undefined, ["sud africa"]],
  ["EG", "af", "Egypt", "Egitto", "Ägypten", "en Égypte", "Egipto"], ["MA", "af", "Morocco", "Marocco", "Marokko", "au Maroc", "Marruecos"],
];

export type Country = { cc: string; cont: Cont } & Named;
const frName = (withPrep: string) => withPrep.replace(/^(en|au|aux|à)\s+/, "");
export const COUNTRIES: Country[] = ROWS.map(([cc, cont, en, it, de, fr, es, ins]) => ({
  cc, cont, ...named({ en, it, de, fr: frName(fr), es }, { fr, ...ins }),
}));
const BY_CC = new Map(COUNTRIES.map((c) => [c.cc, c]));
const BY_NAME = new Map<string, Country>();
for (const [cc, , en, it, de, fr, es, , al] of ROWS) for (const n of [en, it, de, frName(fr), es, ...(al ?? [])]) if (!BY_NAME.has(norm(n))) BY_NAME.set(norm(n), BY_CC.get(cc) as Country);

/** Paese dal nome scritto nel catalogo (italiano, inglese o variante): "Italia", "Germany", "Türkiye". */
export function countryOf(name: string | null | undefined): Country | null {
  return name ? BY_NAME.get(norm(name)) ?? null : null;
}
export const countryByCc = (cc: string | null | undefined): Country | null => (cc ? BY_CC.get(cc) ?? null : null);
/** Nome del paese nella lingua dell'hub; se il paese non è in tabella resta quello del catalogo. */
export const countryLabel = (name: string | null | undefined, l: HubLang): string => countryOf(name)?.[l].name ?? name ?? "";

export const MONTH: Record<HubLang, string[]> = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  it: ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"],
  de: ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"],
  fr: ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"],
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
};
/** "in June" · "a giugno" (in italiano "ad aprile", "ad agosto", "ad ottobre") · "im Juni" · "en juin" · "en junio". */
export const inMonth = (m: number, l: HubLang) => {
  const n = MONTH[l][m - 1];
  return l === "en" ? `in ${n}` : l === "it" ? `${/^[aeiou]/.test(n) ? "ad" : "a"} ${n}` : l === "de" ? `im ${n}` : `en ${n}`;
};
export const monthSlug = (m: number, l: HubLang) => slugify(MONTH[l][m - 1], l);
export const monthOf = (date: string | null | undefined): number | null => (date && /^\d{4}-\d{2}/.test(date) ? Number(date.slice(5, 7)) : null);
export const DIST_SLUG: Record<HubLang, Record<"full" | "half", string>> = {
  en: { full: "full-distance", half: "70-3" },
  it: { full: "distanza-full", half: "70-3" },
  de: { full: "langdistanz", half: "70-3" },
  fr: { full: "distance-full", half: "70-3" },
  es: { full: "distancia-full", half: "70-3" },
};

/** Testi brevi dei collegamenti agli hub (anchor descrittive), usati in footer, elenco gare e schede. */
export const HUB_LINK: Record<HubLang, { all: string; allLong: string; inCountry: string; inMonth: string; full: string; half: string; byCountry: string; byMonth: string; byDist: string; byCont: string; lists: string; browse: string; results: string }> = {
  en: {
    all: "Browse races", allLong: "Browse IRONMAN and 70.3 races by country, month and course", inCountry: "Races {in}", inMonth: "Races {in}",
    full: "Full-distance IRONMAN races", half: "IRONMAN 70.3 races", byCountry: "Races by country", byMonth: "Races by month", byDist: "By distance", byCont: "By continent", lists: "Course rankings", browse: "Browse the calendar", results: "Latest results",
  },
  it: {
    all: "Sfoglia le gare", allLong: "Sfoglia le gare IRONMAN e 70.3 per paese, mese e percorso", inCountry: "Gare {in}", inMonth: "Gare {in}",
    full: "Gare IRONMAN distanza full", half: "Gare IRONMAN 70.3", byCountry: "Gare per paese", byMonth: "Gare per mese", byDist: "Per distanza", byCont: "Per continente", lists: "Classifiche dei percorsi", browse: "Sfoglia il calendario", results: "Ultimi risultati",
  },
  de: {
    all: "Rennen finden", allLong: "IRONMAN- und 70.3-Rennen nach Land, Monat und Strecke durchsuchen", inCountry: "Rennen {in}", inMonth: "Rennen {in}",
    full: "IRONMAN-Rennen über die Langdistanz", half: "IRONMAN-70.3-Rennen", byCountry: "Rennen nach Land", byMonth: "Rennen nach Monat", byDist: "Nach Distanz", byCont: "Nach Kontinent", lists: "Strecken-Ranglisten", browse: "Kalender durchsuchen", results: "Neueste Ergebnisse",
  },
  fr: {
    all: "Parcourir les courses", allLong: "Parcourir les courses IRONMAN et 70.3 par pays, mois et parcours", inCountry: "Courses {in}", inMonth: "Courses {in}",
    full: "Courses IRONMAN distance full", half: "Courses IRONMAN 70.3", byCountry: "Courses par pays", byMonth: "Courses par mois", byDist: "Par distance", byCont: "Par continent", lists: "Classements des parcours", browse: "Parcourir le calendrier", results: "Derniers résultats",
  },
  es: {
    all: "Explorar carreras", allLong: "Explorar las carreras IRONMAN y 70.3 por país, mes y recorrido", inCountry: "Carreras {in}", inMonth: "Carreras {in}",
    full: "Carreras IRONMAN distancia full", half: "Carreras IRONMAN 70.3", byCountry: "Carreras por país", byMonth: "Carreras por mes", byDist: "Por distancia", byCont: "Por continente", lists: "Clasificaciones de recorridos", browse: "Explorar el calendario", results: "Últimos resultados",
  },
};

export type GeoLink = { href: string; label: string; n: number };
type Lite = { country: string | null; race_date: string | null; distance: "full" | "half" };
/**
 * Collegamenti agli hub che dipendono solo dall'elenco gare (paese, mese, distanza):
 * stessi criteri di lib/site/hubs (almeno HUB_MIN gare), senza leggere altro.
 */
export function geoLinks(races: Lite[], lang: Lang | string): { countries: GeoLink[]; months: GeoLink[]; dists: GeoLink[] } {
  const l = hubLang(lang), x = HUB_LINK[l];
  const byC = new Map<string, number>(), byM = new Map<number, number>();
  let full = 0, half = 0;
  for (const r of races) {
    const c = countryOf(r.country), m = monthOf(r.race_date);
    if (c) byC.set(c.cc, (byC.get(c.cc) ?? 0) + 1);
    if (m) byM.set(m, (byM.get(m) ?? 0) + 1);
    if (r.distance === "full") full++; else half++;
  }
  const countries = [...byC].filter(([, n]) => n >= HUB_MIN).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([cc, n]) => {
    const c = BY_CC.get(cc) as Country;
    return { href: hubPath(l, c[l].slug), label: x.inCountry.replace("{in}", c[l].in), n };
  });
  const months = [...byM].filter(([, n]) => n >= HUB_MIN).sort((a, b) => a[0] - b[0]).map(([m, n]) => ({ href: hubPath(l, monthSlug(m, l)), label: x.inMonth.replace("{in}", inMonth(m, l)), n }));
  const dists: GeoLink[] = [];
  if (full >= HUB_MIN) dists.push({ href: hubPath(l, DIST_SLUG[l].full), label: x.full, n: full });
  if (half >= HUB_MIN) dists.push({ href: hubPath(l, DIST_SLUG[l].half), label: x.half, n: half });
  return { countries, months, dists };
}
