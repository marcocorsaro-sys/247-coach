// Versione markdown della scheda gara, per gli assistenti AI (piano SEO/GEO, punto 2.4).
// Stessi dati e stesse etichette della pagina: fatti chiave, percorso, split, consigli, viaggio,
// domande frequenti, link alle pagine di approfondimento. Nessun testo proprio oltre ai titoli
// già presenti nel dizionario del sito.
import type { Lang } from "@/lib/i18n/config";
import type { T } from "@/lib/i18n";
import type { FactsRow } from "@/components/site/DataFacet";
import { DATA_FACET_I18N, FACET_I18N, dataFacetPath, facetPath, facetsFor, type DataFacet } from "@/lib/site/facets";
import { raceKeyFacts, raceName } from "@/lib/site/raceSeo";
import { racePath, type RaceBundle } from "@/lib/site/races";
import { coachPath } from "@/lib/site/coach";
import { SITE } from "@/lib/site/jsonld";

const one = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
const cell = (s: string | null | undefined) => one(s).replace(/\|/g, "/");

export function raceMarkdown(b: RaceBundle, lang: Lang, t: T, facts: FactsRow | null, dfs: DataFacet[]): string {
  const r = b.race, rp = racePath(r, lang), abs = (p: string) => `${SITE}${p}`;
  const title = `${raceName(r)} ${r.race_date?.slice(0, 4) ?? ""}`.trim();
  const out: string[] = [`# ${title}`, ""];
  if (one(r.tagline)) out.push(`> ${one(r.tagline)}`, "");
  if (one(r.intro)) out.push(one(r.intro), "");
  out.push(abs(rp), "");

  for (const f of raceKeyFacts(r, lang, t, facts, dfs)) {
    out.push(`## ${f.q}`, "", `${f.a}${f.note ? `. ${f.note}` : ""}`);
    if (f.href && f.more) out.push("", `[${f.more}](${abs(f.href)})`);
    out.push("");
  }

  const legs = ([["swim", "leg.swim"], ["bike", "leg.bike"], ["run", "leg.run"]] as const)
    .map(([k, label]) => ({ label: t(label), bullets: (r.legs?.[k]?.bullets ?? []).map(one).filter(Boolean) }))
    .filter((l) => l.bullets.length);
  if (legs.length) {
    out.push(`## ${t("toc.course")}`, "");
    for (const l of legs) out.push(`### ${l.label}`, "", ...l.bullets.map((x) => `- ${x}`), "");
  }

  const splits = r.splits ?? [];
  if (splits.length) {
    out.push(`| ${t("race.goal")} | ${t("leg.swim")} | ${t("leg.bike")} | ${t("leg.run")} | ${t("race.total")} |`, "| --- | --- | --- | --- | --- |");
    for (const s of splits) out.push(`| ${cell(s.goal)} | ${cell(s.swim)} | ${cell(s.bike)} | ${cell(s.run)} | ${cell(s.total)} |`);
    out.push("", t("race.splitsNote"), "");
  }

  const pairs = (h: string, rows: { t: string; x: string }[]) => {
    const ok = rows.filter((x) => one(x.t) && one(x.x));
    if (ok.length) out.push(`## ${h}`, "", ...ok.map((x) => `- **${one(x.t)}**: ${one(x.x)}`), "");
  };
  pairs(t("race.demands"), (r.demands ?? []).map((d) => ({ t: d.t, x: d.b })));
  pairs(t("toc.tips"), (r.tips ?? []).map((d) => ({ t: d.t, x: d.p })));
  pairs(t("toc.travel"), (r.logistics ?? []).map((d) => ({ t: d.t, x: d.p })));

  const faq = (r.faq ?? []).filter((x) => one(x.q) && one(x.a));
  if (faq.length) {
    out.push("## FAQ", "");
    for (const x of faq) out.push(`### ${one(x.q)}`, "", one(x.a), "");
  }

  const guides = [
    ...facetsFor(b).map((f) => ({ name: FACET_I18N[lang][f].label, url: facetPath(rp, lang, f) })),
    ...dfs.map((f) => ({ name: DATA_FACET_I18N[lang][f].label, url: dataFacetPath(rp, lang, f) })),
  ];
  out.push(`## ${raceName(r)}`, "", ...guides.map((g) => `- [${g.name}](${abs(g.url)})`), `- [${t("nav.coach")}](${abs(coachPath(lang === "it" ? "it" : "en", "hub"))})`, "");

  out.push("---", "", t("disc.header"), "");
  return out.join("\n");
}
