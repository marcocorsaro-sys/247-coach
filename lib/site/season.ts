// ============================================================================
// Stagione in un colpo d'occhio: calendario su linea del tempo, 247 Speed Index
// e mappa del mondo. Il 247 Speed Index è 100 per la gara media della distanza:
// sopra 100 il percorso è più veloce, sotto è più lento. Viene dal confronto
// degli stessi atleti su percorsi diversi (lib/site/raceStats).
// ============================================================================
import { createPublicClient } from "@/lib/supabase/public";
import type { Lang } from "@/lib/i18n/config";
import { listRaces, racePath, raceTitle, type Race } from "./races";
import { raceStatsFor } from "./raceStats";
import { EDITIONS } from "./athletes";

export type SeasonRace = {
  slug: string; title: string; href: string; date: string | null; cat: "full" | "half"; country: string | null; city: string | null;
  idx: number | null; legs: { swim: number | null; bike: number | null; run: number | null }; field: number | null; lat: number | null; lon: number | null;
};
const toIdx = (d: number | undefined) => (d == null ? null : Math.round((100 - d) * 10) / 10);

export async function seasonRaces(lang: Lang, withCoords = false): Promise<SeasonRace[]> {
  const races = await listRaces(lang);
  const geo = new Map<string, { lat: number; lon: number }>();
  if (withCoords) {
    try {
      const { data } = await createPublicClient().from("event_race_facts").select("race_id,lat,lon").not("lat", "is", null).limit(1000);
      for (const g of (data ?? []) as { race_id: string; lat: number; lon: number }[]) geo.set(g.race_id, { lat: Number(g.lat), lon: Number(g.lon) });
    } catch { /* senza coordinate la mappa mostra solo l'elenco */ }
  }
  return races.map((r: Race) => {
    const s = raceStatsFor(r.slug), g = geo.get(r.id);
    return {
      slug: r.slug, title: raceTitle(r).replace(/(70\.3\s+){2,}/g, "70.3 ").replace(/(70\.3 .*?)\s+70\.3$/, "$1"), href: racePath(r, lang), date: r.race_date, cat: r.distance, country: r.country, city: r.city,
      idx: toIdx(s?.diff.finish), legs: { swim: toIdx(s?.diff.swim), bike: toIdx(s?.diff.bike), run: toIdx(s?.diff.run) },
      field: EDITIONS.find((e) => e.slug === r.slug)?.fin ?? null, lat: g?.lat ?? null, lon: g?.lon ?? null,
    };
  });
}
/** Colore dell'indice: arancio = percorso veloce, azzurro = lento, chiaro = nella media. */
export function idxColor(idx: number | null): string {
  if (idx == null) return "#6f675c";
  const t = Math.max(-1, Math.min(1, (idx - 100) / 9));
  const mix = (a: number[], b: number[], k: number) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  const mid = [233, 226, 214], fast = [255, 77, 20], slow = [86, 170, 222];
  const c = t >= 0 ? mix(mid, fast, t) : mix(mid, slow, -t);
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

type Txt = Record<string, string>;
export const SEASON: Record<"en" | "it", Txt> = {
  en: {
    calTitle: "IRONMAN and 70.3 calendar {y}: every race on one timeline, ranked by course speed", calH1a: "The {y} season", calH1b: "on one line",
    calLead: "Every IRONMAN and 70.3 race of {y} placed on its date. The colour is the 247 Speed Index: how fast the course is, measured on athletes who raced more than one course.",
    full: "IRONMAN · full distance", half: "IRONMAN 70.3", fast: "Faster course", slow: "Slower course", avg: "Average", noIdx: "No index yet", size: "Dot size: finishers of the last edition",
    rankH: "247 Speed Index ranking", rankLead: "100 is the average race of that distance. Above 100 the course is faster, below it is slower. One point is about one percent of finish time.",
    race: "Race", date: "Date", index: "Index", swim: "Swim", bike: "Bike", run: "Run", perMonth: "Races per month",
    method: "How it is calculated: for athletes who finished more than one race we compare their times across courses, so the index reflects the course and the day, not who showed up. Editions with a shortened or cancelled leg are left out. Races without enough results have no index.",
    toMap: "See the races on the world map", toCal: "See the season on a timeline", toConv: "Convert a time between two races",
    mapTitle: "World map of IRONMAN and 70.3 races, with satellite view of every venue", mapH1a: "Every race", mapH1b: "on the map",
    mapLead: "Pick a race to fly to its venue and switch to satellite view. Colours follow the 247 Speed Index.",
    pick: "Choose a race", search: "Search a race or a country", satellite: "Satellite", street: "Map", guide: "Race guide", world: "Whole world", loading: "Loading the map…", mapErr: "The map could not be loaded. The list of races still works.",
    courseNote: "The satellite view shows the race venue. The swim, bike and run course lines are not drawn yet: we are adding them race by race.", n: "{n} races",
  },
  it: {
    calTitle: "Calendario IRONMAN e 70.3 {y}: tutte le gare su una linea del tempo, ordinate per velocità del percorso", calH1a: "La stagione {y}", calH1b: "su una linea",
    calLead: "Tutte le gare IRONMAN e 70.3 del {y} messe sulla loro data. Il colore è il 247 Speed Index: quanto è veloce il percorso, misurato sugli atleti che hanno corso più di una gara.",
    full: "IRONMAN · distanza full", half: "IRONMAN 70.3", fast: "Percorso più veloce", slow: "Percorso più lento", avg: "Nella media", noIdx: "Indice non ancora disponibile", size: "Grandezza del punto: arrivati dell'ultima edizione",
    rankH: "La classifica del 247 Speed Index", rankLead: "100 è la gara media di quella distanza. Sopra 100 il percorso è più veloce, sotto è più lento. Un punto vale circa l'uno per cento del tempo finale.",
    race: "Gara", date: "Data", index: "Indice", swim: "Nuoto", bike: "Bici", run: "Corsa", perMonth: "Gare per mese",
    method: "Come si calcola: per gli atleti che hanno finito più di una gara confrontiamo i loro tempi tra percorsi diversi, così l'indice misura il percorso e la giornata, non chi si è presentato. Le edizioni con una frazione accorciata o annullata restano fuori. Le gare senza abbastanza risultati non hanno indice.",
    toMap: "Guarda le gare sulla mappa del mondo", toCal: "Guarda la stagione sulla linea del tempo", toConv: "Converti un tempo tra due gare",
    mapTitle: "Mappa del mondo delle gare IRONMAN e 70.3, con vista satellite di ogni sede", mapH1a: "Tutte le gare", mapH1b: "sulla mappa",
    mapLead: "Scegli una gara per volare sulla sua sede e passare alla vista satellite. I colori seguono il 247 Speed Index.",
    pick: "Scegli una gara", search: "Cerca una gara o un paese", satellite: "Satellite", street: "Mappa", guide: "Guida alla gara", world: "Tutto il mondo", loading: "Carico la mappa…", mapErr: "Non è stato possibile caricare la mappa. L'elenco delle gare funziona lo stesso.",
    courseNote: "La vista satellite mostra la sede della gara. Le linee dei percorsi di nuoto, bici e corsa non sono ancora disegnate: le stiamo aggiungendo gara per gara.", n: "{n} gare",
  },
};
export const seasonLang = (l: Lang | string): "en" | "it" => (l === "it" ? "it" : "en");
export const sFill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
export const calendarPath = (l: Lang | string) => `/${l}/calendar`;
export const mapPath = (l: Lang | string) => `/${l}/map`;
