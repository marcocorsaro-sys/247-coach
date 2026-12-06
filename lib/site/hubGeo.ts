// ============================================================================
// Pagine hub del catalogo gare (per paese, continente, mese, distanza, liste):
// la parte leggera e senza dipendenze, usabile anche nei componenti client.
// URL: /en/ironman-races/italy · /it/gare-ironman/italia. Il segmento è statico
// e diverso da RACES_SEG, così non entra in app/[lang]/[section].
// I testi degli hub esistono in inglese e italiano: nelle altre lingue l'hub non
// viene generato (stessa regola di lib/site/seoLangs: si indicizza solo ciò che
// è davvero localizzato) e i link puntano alla versione inglese.
// Slug e nomi dei paesi sono scritti qui a mano, non presi da Intl: un cambio
// di versione ICU non deve cambiare gli URL.
// ============================================================================
import type { Lang } from "@/lib/i18n/config";

export type HubLang = "en" | "it";
export const HUB_LANGS: HubLang[] = ["en", "it"];
export const HUB_SEG: Record<HubLang, string> = { en: "ironman-races", it: "gare-ironman" };
export const hubLang = (l: Lang | string): HubLang => (l === "it" ? "it" : "en");
export const hubsPath = (l: Lang | string) => `/${hubLang(l)}/${HUB_SEG[hubLang(l)]}`;
export const hubPath = (l: Lang | string, slug: string) => `${hubsPath(l)}/${slug}`;
/** Un hub esiste solo con almeno tre gare: sotto è una pagina vuota o un doppione. */
export const HUB_MIN = 3;

export type Cont = "eu" | "na" | "sa" | "as" | "oc" | "af";
export const CONTS: Cont[] = ["eu", "na", "sa", "as", "oc", "af"];
type Named = Record<HubLang, { name: string; in: string; slug: string }>;
export const CONT: Record<Cont, Named> = {
  eu: { en: { name: "Europe", in: "in Europe", slug: "europe" }, it: { name: "Europa", in: "in Europa", slug: "europa" } },
  na: { en: { name: "North America", in: "in North America", slug: "north-america" }, it: { name: "Nord America", in: "in Nord America", slug: "nord-america" } },
  sa: { en: { name: "South America", in: "in South America", slug: "south-america" }, it: { name: "Sud America", in: "in Sud America", slug: "sud-america" } },
  as: { en: { name: "Asia", in: "in Asia", slug: "asia" }, it: { name: "Asia", in: "in Asia", slug: "asia" } },
  oc: { en: { name: "Oceania", in: "in Oceania", slug: "oceania" }, it: { name: "Oceania", in: "in Oceania", slug: "oceania" } },
  af: { en: { name: "Africa", in: "in Africa", slug: "africa" }, it: { name: "Africa", in: "in Africa", slug: "africa" } },
};

// [codice ISO, continente, nome inglese, nome italiano, "in …" inglese, "in …" italiano, altri nomi con cui compare nel catalogo]
// La Turchia sta con l'Europa, come nel calendario regionale delle gare.
type Row = [string, Cont, string, string, string?, string?, string[]?];
const ROWS: Row[] = [
  ["IT", "eu", "Italy", "Italia"], ["FR", "eu", "France", "Francia"], ["DE", "eu", "Germany", "Germania"], ["ES", "eu", "Spain", "Spagna"],
  ["PT", "eu", "Portugal", "Portogallo"], ["GB", "eu", "United Kingdom", "Regno Unito", "in the United Kingdom", "nel Regno Unito", ["uk", "great britain", "gran bretagna", "england", "wales", "scotland"]],
  ["AT", "eu", "Austria", "Austria"], ["CH", "eu", "Switzerland", "Svizzera"], ["DK", "eu", "Denmark", "Danimarca"], ["SE", "eu", "Sweden", "Svezia"],
  ["EE", "eu", "Estonia", "Estonia"], ["HR", "eu", "Croatia", "Croazia"], ["RO", "eu", "Romania", "Romania"], ["BE", "eu", "Belgium", "Belgio"],
  ["NL", "eu", "Netherlands", "Paesi Bassi", "in the Netherlands", "nei Paesi Bassi", ["olanda", "the netherlands", "holland"]], ["LU", "eu", "Luxembourg", "Lussemburgo"],
  ["TR", "eu", "Turkey", "Turchia", undefined, undefined, ["türkiye", "turkiye"]], ["IE", "eu", "Ireland", "Irlanda"], ["FI", "eu", "Finland", "Finlandia"],
  ["NO", "eu", "Norway", "Norvegia"], ["PL", "eu", "Poland", "Polonia"], ["GR", "eu", "Greece", "Grecia"], ["SI", "eu", "Slovenia", "Slovenia"],
  ["HU", "eu", "Hungary", "Ungheria"], ["CZ", "eu", "Czechia", "Repubblica Ceca", undefined, "in Repubblica Ceca", ["czech republic"]],
  ["US", "na", "United States", "Stati Uniti", "in the United States", "negli Stati Uniti", ["usa", "united states of america", "u.s.a.", "us"]],
  ["CA", "na", "Canada", "Canada"], ["MX", "na", "Mexico", "Messico"], ["PR", "na", "Puerto Rico", "Porto Rico", undefined, "a Porto Rico"],
  ["SV", "na", "El Salvador", "El Salvador"], ["PA", "na", "Panama", "Panama", undefined, "a Panama"], ["CR", "na", "Costa Rica", "Costa Rica"],
  ["DO", "na", "Dominican Republic", "Repubblica Dominicana", "in the Dominican Republic", "nella Repubblica Dominicana"],
  ["BR", "sa", "Brazil", "Brasile"], ["CL", "sa", "Chile", "Cile"], ["AR", "sa", "Argentina", "Argentina"], ["CO", "sa", "Colombia", "Colombia"],
  ["PY", "sa", "Paraguay", "Paraguay"], ["EC", "sa", "Ecuador", "Ecuador"], ["PE", "sa", "Peru", "Perù", undefined, undefined, ["peru"]], ["UY", "sa", "Uruguay", "Uruguay"],
  ["PH", "as", "Philippines", "Filippine", "in the Philippines", "nelle Filippine"], ["MY", "as", "Malaysia", "Malesia", undefined, undefined, ["malaysia"]],
  ["VN", "as", "Vietnam", "Vietnam"], ["OM", "as", "Oman", "Oman"], ["TW", "as", "Chinese Taipei", "Taipei Cinese", undefined, "a Taipei Cinese", ["taiwan"]],
  ["IN", "as", "India", "India"], ["JP", "as", "Japan", "Giappone"], ["QA", "as", "Qatar", "Qatar"], ["CN", "as", "China", "Cina"],
  ["LK", "as", "Sri Lanka", "Sri Lanka"], ["BH", "as", "Bahrain", "Bahrein", undefined, undefined, ["bahrain"]], ["KR", "as", "South Korea", "Corea del Sud"],
  ["TH", "as", "Thailand", "Thailandia"], ["ID", "as", "Indonesia", "Indonesia"], ["SG", "as", "Singapore", "Singapore", undefined, "a Singapore"],
  ["AE", "as", "United Arab Emirates", "Emirati Arabi Uniti", "in the United Arab Emirates", "negli Emirati Arabi Uniti", ["uae"]], ["IL", "as", "Israel", "Israele"],
  ["KZ", "as", "Kazakhstan", "Kazakistan"],
  ["AU", "oc", "Australia", "Australia"], ["NZ", "oc", "New Zealand", "Nuova Zelanda"],
  ["ZA", "af", "South Africa", "Sudafrica", undefined, undefined, ["sud africa"]], ["EG", "af", "Egypt", "Egitto"], ["MA", "af", "Morocco", "Marocco"],
];

const norm = (s: string) => s.normalize("NFC").trim().toLowerCase();
export const slugify = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export type Country = { cc: string; cont: Cont } & Named;
export const COUNTRIES: Country[] = ROWS.map(([cc, cont, en, it, inEn, inIt]) => ({
  cc, cont,
  en: { name: en, in: inEn ?? `in ${en}`, slug: slugify(en) },
  it: { name: it, in: inIt ?? `in ${it}`, slug: slugify(it) },
}));
const BY_CC = new Map(COUNTRIES.map((c) => [c.cc, c]));
const BY_NAME = new Map<string, Country>();
for (const [cc, , en, it, , , al] of ROWS) for (const n of [en, it, ...(al ?? [])]) BY_NAME.set(norm(n), BY_CC.get(cc) as Country);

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
};
/** "in June" · "a giugno" (in italiano "ad aprile", "ad agosto", "ad ottobre"). */
export const inMonth = (m: number, l: HubLang) => (l === "en" ? `in ${MONTH.en[m - 1]}` : `${/^[aeiou]/.test(MONTH.it[m - 1]) ? "ad" : "a"} ${MONTH.it[m - 1]}`);
export const monthSlug = (m: number, l: HubLang) => slugify(MONTH[l][m - 1]);
export const monthOf = (date: string | null | undefined): number | null => (date && /^\d{4}-\d{2}/.test(date) ? Number(date.slice(5, 7)) : null);
export const DIST_SLUG: Record<HubLang, Record<"full" | "half", string>> = {
  en: { full: "full-distance", half: "70-3" },
  it: { full: "distanza-full", half: "70-3" },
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
