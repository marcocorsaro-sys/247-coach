// Versione markdown delle pagine dei dati sotto una gara: risultati, iscrizione e prezzi, meteo e
// acqua, tempi massimi, negozi bici, per gli assistenti AI (piano SEO/GEO, punto 2.4). Stessi dati e stesse
// etichette della pagina (components/site/DataFacet.tsx): nessun testo proprio oltre ai titoli
// già presenti nel sito. Recensioni e slot mondiali restano solo in HTML.
import { LOCALE, type Lang } from "@/lib/i18n/config";
import type { T } from "@/lib/i18n";
import type { FactsRow } from "@/components/site/DataFacet";
import { DATA_UI, fillUi } from "@/lib/site/dataUi";
import { DATA_FACET_I18N, DATA_FAQ_RX, FACET_I18N, FACET_UI, dataFacetPath, facetPath, fillData, type DataFacet, type Facet } from "@/lib/site/facets";
import type { Finisher } from "@/lib/site/facts";
import { isoCurrency, SITE } from "@/lib/site/jsonld";
import { raceName, raceNameSeo } from "@/lib/site/raceSeo";
import { racePath, type RaceBundle } from "@/lib/site/races";

/** Pagine dei dati che hanno la versione markdown. */
export const MD_DATA_FACETS: DataFacet[] = ["results", "registration", "weather", "cutoffs", "bikeshops"];

const one = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
const cell = (s: string | number | null | undefined) => one(s == null ? "" : String(s)).replace(/\|/g, "/");
const host = (url: string | null | undefined) => (url ?? "").replace(/^https?:\/\/(www\.)?/, "");

export function dataMarkdown(b: RaceBundle, lang: Lang, t: T, f: DataFacet, facets: Facet[], facts: FactsRow, dfs: DataFacet[]): string {
  const r = b.race, rp = racePath(r, lang), abs = (p: string) => `${SITE}${p}`;
  const u = DATA_UI[lang], ui = FACET_UI[lang], loc = LOCALE[lang];
  const o = facts.official, res = facts.results;
  const n1 = (x: number | null | undefined) => (x == null || Number.isNaN(x) ? "" : x.toLocaleString(loc, { maximumFractionDigits: 1 }));
  const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString(loc, { day: "numeric", month: "long", year: "numeric" }) : "");
  const money = (p: number, cur: string | null) => {
    const c = isoCurrency(cur);
    try { return c ? new Intl.NumberFormat(loc, { style: "currency", currency: c, maximumFractionDigits: 0 }).format(p) : `${Math.round(p)} ${cur ?? ""}`.trim(); } catch { return `${Math.round(p)} ${cur ?? ""}`.trim(); }
  };
  const kpis = (items: { v: string; l: string }[]) => items.filter((k) => k.v).map((k) => `- ${k.l}: ${k.v}`);
  const src = (text: string, href?: string | null) => `${u.source}: ${href ? `[${text}](${href})` : text}`;
  const checked = fillUi(u.checked, { d: day(facts.official_at) });
  const wc = r.distance === "half" ? "IRONMAN 70.3 World Championship" : "IRONMAN World Championship";
  const v = { race: raceNameSeo(r, lang, facts.geo_label), year: res?.year ?? facts.results_year ?? null, wc };
  const txt = DATA_FACET_I18N[lang][f];
  const year = r.race_date?.slice(0, 4) ?? "";

  const out: string[] = [`# ${fillData(txt.title, v)}`, "", fillData(txt.desc, v), "", abs(dataFacetPath(rp, lang, f)), ""];

  if (f === "results" && res) {
    const table = (rows: Finisher[], withDiv: boolean) => [
      `| ${withDiv ? u.cat : "#"} | ${u.athlete} | ${u.country} | ${u.time} |`, "| --- | --- | --- | --- |",
      ...rows.map((x, i) => `| ${withDiv ? cell(x.div) : x.pos ?? i + 1} | ${cell(x.name)} | ${cell(x.country)} | ${cell(x.time)} |`), "",
    ];
    out.push(...kpis([
      { v: String(res.starters || ""), l: u.starters }, { v: String(res.finishers || ""), l: u.finishers }, { v: String(res.dnf || ""), l: u.dnf },
      { v: res.median.M ?? "", l: `${u.median}, ${u.men}` }, { v: res.median.F ?? "", l: `${u.median}, ${u.women}` },
    ]), "", fillUi(u.resultsNote, { year: res.year }), "");
    if (res.overall.M.length) out.push(`## ${u.overall}: ${u.men}`, "", ...table(res.overall.M, false));
    if (res.overall.F.length) out.push(`## ${u.overall}: ${u.women}`, "", ...table(res.overall.F, false));
    if (res.ag.length) out.push(`## ${u.agWinners}`, "", ...table(res.ag, true));
    out.push(src(res.source, res.url), "");
  }

  if (f === "registration" && o) {
    const tiers = (o.price_tiers ?? []).filter((x) => x.price != null);
    out.push(...kpis([
      { v: one(o.status), l: u.status }, { v: one(o.opens_at), l: u.opens },
      { v: tiers.length ? money(Math.min(...tiers.map((x) => x.price!)), tiers[0].currency) : "", l: u.prices },
    ]), "");
    if (o.register_url) out.push(`[${u.register}](${o.register_url})${o.athlete_guide_url ? ` · [${u.guide}](${o.athlete_guide_url})` : ""}`, "");
    if (tiers.length) out.push(`## ${u.prices}`, "", ...tiers.map((x) => `- **${one(x.name)}**: ${money(x.price!, x.currency)}${one(x.notes) ? ` (${one(x.notes)})` : ""}`), "");
    if (o.options?.length) out.push(`## ${u.options}`, "", ...o.options.map((x) => `- **${one(x.name)}**${one(x.description) ? `: ${one(x.description)}` : ""}${x.url ? ` ${x.url}` : ""}`), "");
    if (one(o.transfer_policy)) out.push(`## ${u.transfer}`, "", one(o.transfer_policy), "");
    out.push(src(`${host(facts.official_url)} · ${checked}`, facts.official_url), "", u.regNote, "");
  }

  if (f === "weather" && facts.climate) {
    const c = facts.climate, w = facts.water, ot = o?.temps;
    out.push(...kpis([
      { v: n1(c.tmax_avg) ? `${n1(c.tmax_avg)} °C` : "", l: u.airMax }, { v: n1(c.tmin_avg) ? `${n1(c.tmin_avg)} °C` : "", l: u.airMin },
      { v: `${c.rain_days_pct}%`, l: u.rainDays }, { v: `${c.wind_avg_kmh} km/h`, l: u.wind }, { v: `${c.gust_avg_kmh} km/h`, l: u.gusts },
      { v: c.humidity_avg != null ? `${c.humidity_avg}%` : "", l: u.humidity },
      { v: w ? `${n1(w.avg_c)} °C` : ot?.water_c != null ? `${n1(ot.water_c)} °C` : "", l: u.water },
    ]), "", `${fillUi(u.climateNote, { w: c.window_days, n: c.years })}${w ? ` ${fillUi(u.waterNote, { years: w.years.join(", ") })} (${n1(w.min_c)}-${n1(w.max_c)} °C)` : ""}`, "");
    if (ot && (ot.air_high_c != null || ot.water_c != null)) {
      out.push(`${u.officialTemps}: ${[ot.air_high_c != null ? `${n1(ot.air_low_c)}-${n1(ot.air_high_c)} °C` : "", ot.water_c != null ? `${u.water} ${n1(ot.water_c)} °C` : "", one(o?.wetsuit_note)].filter(Boolean).join(" · ")}`, "");
    }
    if (c.by_year?.length) {
      out.push(`## ${u.byYear}`, "", `| ${u.year} | ${u.airMax} | ${u.airMin} | ${u.rain} | ${u.wind} | ${u.gusts} |`, "| --- | --- | --- | --- | --- | --- |",
        ...c.by_year.map((y) => `| ${y.year} | ${n1(y.tmax)} °C | ${n1(y.tmin)} °C | ${n1(y.precip)} mm | ${y.wind} km/h | ${y.gust} km/h |`), "",
        src(`${c.source}${w ? ` · ${w.source}` : ""} (CC BY 4.0)`, "https://open-meteo.com/"), "");
    }
  }

  if (f === "cutoffs" && o) {
    out.push(`## ${u.cutoffs}`, "", ...o.cutoffs.map((c) => `- **${one(c.name)}**: ${one(c.time)}${one(c.notes) ? ` (${one(c.notes)})` : ""}`), "");
    if (o.start_times?.length) out.push(`## ${u.starts}`, "", ...o.start_times.map((s) => `- ${one(s.label)}: ${one(s.time)}`), "");
    out.push(src(checked, facts.official_url), "");
  }

  if (f === "bikeshops" && facts.bike_shops?.length) {
    out.push(u.shopsNote, "");
    for (const s of facts.bike_shops) {
      const map = s.url ?? `https://www.openstreetmap.org/?mlat=${s.lat}&mlon=${s.lon}#map=17/${s.lat}/${s.lon}`;
      out.push(`## ${cell(s.name)}`, "", ...[
        `- ${[`${n1(s.km)} km`, s.rating ? `★ ${n1(s.rating)}${s.reviews ? ` (${s.reviews})` : ""}` : "", s.repair ? u.repair : "", s.rental ? u.rental : ""].filter(Boolean).join(" · ")}`,
        one(s.address) ? `- ${one(s.address)}` : "",
        one(s.hours) ? `- ${u.hours}: ${one(s.hours)}` : "",
        `- ${[one(s.phone), s.website ? `[${u.site}](${s.website})` : "", `[${u.map}](${map})`].filter(Boolean).join(" · ")}`,
      ].filter(Boolean), "");
    }
    out.push(facts.bike_shops.some((x) => x.source === "google") ? src("Google Maps", "https://www.google.com/maps") : src("© OpenStreetMap contributors (ODbL)", "https://www.openstreetmap.org/copyright"), "");
  }

  const faq = (r.faq ?? []).filter((x) => one(x.q) && one(x.a) && DATA_FAQ_RX[f].test(`${x.q} ${x.a}`)).slice(0, 6);
  if (faq.length) {
    out.push(`## ${ui.faq}`, "");
    for (const x of faq) out.push(`### ${one(x.q)}`, "", one(x.a), "");
  }

  const guides = [
    ...dfs.filter((x) => x !== f).map((x) => ({ name: DATA_FACET_I18N[lang][x].label, url: dataFacetPath(rp, lang, x) })),
    ...facets.map((x) => ({ name: FACET_I18N[lang][x].label, url: facetPath(rp, lang, x) })),
  ];
  out.push(`## ${ui.other}`, "", `- [${`${raceName(r)} ${year}`.trim()}](${abs(rp)})`, ...guides.map((g) => `- [${g.name}](${abs(g.url)})`), "");

  out.push("---", "", t("disc.header"), "");
  return out.join("\n");
}
