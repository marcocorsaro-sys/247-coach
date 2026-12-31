// Versione markdown delle pagine di percorso sotto una gara (nuoto, bici, corsa, giorno gara,
// viaggio), per gli assistenti AI (piano SEO/GEO, punto 2.4). Stessi dati e stesse etichette
// della pagina: fatti del tratto, segmenti, fatti chiave, split, logistica, luoghi, guida,
// domande. Nessun testo proprio oltre ai titoli già presenti nel sito.
import { LOCALE, type Lang } from "@/lib/i18n/config";
import type { T } from "@/lib/i18n";
import type { FactsRow } from "@/components/site/DataFacet";
import { DATA_FACET_I18N, FACET_FAQ_RX, FACET_I18N, FACET_KEY_FACTS, FACET_UI, TOPIC_FACET, dataFacetPath, facetPath, fillFacet, type DataFacet, type Facet } from "@/lib/site/facets";
import { raceKeyFacts, raceName, raceNameSeo } from "@/lib/site/raceSeo";
import { racePath, type RaceBundle } from "@/lib/site/races";
import { SITE } from "@/lib/site/jsonld";

const one = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
const cell = (s: string | null | undefined) => one(s).replace(/\|/g, "/");
const LEG: Partial<Record<Facet, "swim" | "bike" | "run">> = { swim: "swim", bike: "bike", run: "run" };

export function facetMarkdown(b: RaceBundle, lang: Lang, t: T, f: Facet, facets: Facet[], facts: FactsRow | null, dfs: DataFacet[]): string {
  const r = b.race, rp = racePath(r, lang), abs = (p: string) => `${SITE}${p}`;
  const ui = FACET_UI[lang], txt = FACET_I18N[lang][f], loc = LOCALE[lang];
  const num = (n: number | null | undefined) => (n == null ? "" : Number(n).toLocaleString(loc, { maximumFractionDigits: 1 }));
  const km = f === "swim" ? num(r.swim_km) : f === "bike" ? num(r.bike_km) : f === "run" ? num(r.run_km) : "";
  const dplus = r.bike_dplus_m != null ? r.bike_dplus_m.toLocaleString(loc) : "";
  const race = raceNameSeo(r, lang, facts?.geo_label);
  const title = fillFacet(f === "bike" && !dplus ? txt.title.replace(/,? ?\{dplus\}[^,]*,/, ",") : txt.title, { race, km, dplus });
  const art = b.articles.find((a) => TOPIC_FACET[a.topic] === f);
  const year = r.race_date?.slice(0, 4) ?? "";

  const out: string[] = [`# ${title}`, "", one(art?.dek) || fillFacet(txt.desc, { race, km, dplus }), "", abs(facetPath(rp, lang, f)), ""];

  const leg = LEG[f];
  const bullets = leg ? (r.legs?.[leg]?.bullets ?? []).map(one).filter(Boolean) : [];
  const segs = leg ? b.segments.filter((s) => s.leg === leg) : [];
  if (bullets.length) out.push(`## ${ui.facts}`, "", ...bullets.map((x) => `- ${x}`), "");
  if (segs.length) {
    out.push(`## ${ui.segments}`, "");
    for (const s of segs) {
      const grade = s.grade_pct != null && s.grade_pct !== 0 ? `${s.grade_pct > 0 ? "+" : ""}${s.grade_pct} %` : t("race.flat");
      out.push(`- ${s.km_from != null ? `km ${s.km_from}-${s.km_to}: ` : ""}**${one(s.title)}**, ${grade}${s.dplus_m ? `, ${s.dplus_m} m D+` : ""}${one(s.note) ? `. ${one(s.note)}` : ""}`);
    }
    out.push("");
  }

  for (const k of raceKeyFacts(r, lang, t, facts, dfs).filter((x) => FACET_KEY_FACTS[f].includes(x.id))) {
    out.push(`## ${k.q}`, "", `${k.a}${k.note ? `. ${k.note}` : ""}`);
    if (k.href && k.more) out.push("", `[${k.more}](${abs(k.href)})`);
    out.push("");
  }

  if (f === "raceday" && r.splits?.length) {
    out.push(`## ${ui.splits}`, "", `| ${ui.goal} | ${t("leg.swim")} | ${t("leg.bike")} | ${t("leg.run")} | ${ui.total} |`, "| --- | --- | --- | --- | --- |");
    for (const s of r.splits) out.push(`| ${cell(s.goal)} | ${cell(s.swim)} | ${cell(s.bike)} | ${cell(s.run)} | ${cell(s.total)} |`);
    out.push("", t("race.splitsNote"), "");
    const dem = (r.demands ?? []).filter((d) => one(d.t) && one(d.b));
    if (dem.length) out.push(...dem.map((d) => `- **${one(d.t)}**: ${one(d.b)}`), "");
  }
  if (f === "travel") {
    const log = (r.logistics ?? []).filter((d) => one(d.t) && one(d.p));
    if (log.length) out.push(`## ${ui.facts}`, "", ...log.map((d) => `- **${one(d.t)}**: ${one(d.p)}`), "");
    const places = b.places.filter((p) => one(p.title));
    if (places.length) out.push(`## ${ui.places}`, "", ...places.map((p) => `- **${one(p.title)}**${one(p.area) ? ` (${one(p.area)})` : ""}${one(p.body) ? `: ${one(p.body)}` : ""}`), "");
  }

  if (art && art.body_md.trim()) out.push(`## ${one(art.title)}`, "", art.body_md.trim(), "");

  const faq = (r.faq ?? []).filter((x) => one(x.q) && one(x.a) && FACET_FAQ_RX[f].test(`${x.q} ${x.a}`)).slice(0, 6);
  if (faq.length) {
    out.push(`## ${ui.faq}`, "");
    for (const x of faq) out.push(`### ${one(x.q)}`, "", one(x.a), "");
  }

  const guides = [
    ...facets.filter((x) => x !== f).map((x) => ({ name: FACET_I18N[lang][x].label, url: facetPath(rp, lang, x) })),
    ...dfs.map((x) => ({ name: DATA_FACET_I18N[lang][x].label, url: dataFacetPath(rp, lang, x) })),
  ];
  out.push(`## ${ui.other}`, "", `- [${`${raceName(r)} ${year}`.trim()}](${abs(rp)})`, ...guides.map((g) => `- [${g.name}](${abs(g.url)})`), "");

  out.push("---", "", t("disc.header"), "");
  return out.join("\n");
}
