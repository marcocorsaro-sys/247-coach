// /llms.txt: presentazione del sito per gli assistenti AI (llmstxt.org), costruita dal catalogo
// vero: le gare elencate sono quelle pubblicate oggi, gli indirizzi dei facet vengono da facets.ts.
// Breve di proposito: che cos'è il sito, dove sono le cose, come sono fatti gli indirizzi.
import { IS_AI_APP } from "@/lib/branding";
import { LANGS, LANG_NAME, racesPath } from "@/lib/i18n/config";
import { listRaces, racePath, raceTitle } from "@/lib/site/races";
import { translationDatesMap } from "@/lib/site/seoLangs";
import { DATA_FACETS, DATA_FACET_I18N, FACETS, FACET_I18N } from "@/lib/site/facets";
import { EDITIONS, athletesPath } from "@/lib/site/athletes";
import { equivPath, rankPath } from "@/lib/site/career";
import { coachPath } from "@/lib/site/coach";

export const revalidate = 3600;

export async function GET() {
  if (!IS_AI_APP) return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const base = (process.env.NEXT_PUBLIC_APP_URL ?? "https://247coachai.com").replace(/\/$/, "");
  const u = (p: string) => `${base}${p}`;
  const [races, raceTr] = await Promise.all([listRaces("en"), translationDatesMap("event_race_translations")]);
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = races.filter((r) => r.race_date && r.race_date >= today);
  // guida in inglese se tradotta, altrimenti l'originale in italiano
  const guide = (r: (typeof races)[number]) => (raceTr.get(r.id)?.has("en") ? racePath(r, "en") : racePath(r, "it"));
  const line = (r: (typeof races)[number]) => `- [${raceTitle(r)}](${u(guide(r))}): ${r.race_date}${raceTr.get(r.id)?.has("en") ? "" : " (guide in Italian)"}`;
  const full = upcoming.filter((r) => r.distance === "full"), half = upcoming.filter((r) => r.distance === "half");
  const years = (cat: "full" | "half") => { const ys = EDITIONS.filter((e) => e.cat === cat).map((e) => e.y); return ys.length ? `${Math.min(...ys)}-${Math.max(...ys)}` : ""; };
  const ex = upcoming.find((r) => raceTr.get(r.id)?.has("en")) ?? races[0];
  const exPath = ex ? racePath(ex, "en") : `${racesPath("en")}/{race}`;

  const body = `# 24/7 Coach

> Independent guide to IRONMAN and IRONMAN 70.3 races, with an archive of race results and an AI triathlon coach that builds a training plan on a specific race. 24/7 Coach is not affiliated with The IRONMAN Group.

The site has ${races.length} race guides (${races.filter((r) => r.distance === "full").length} full distance, ${races.filter((r) => r.distance === "half").length} IRONMAN 70.3). Guides are written in Italian and translated into ${LANGS.length - 1} more languages (${LANGS.filter((l) => l !== "it").map((l) => LANG_NAME[l]).join(", ")}); a guide is published in a language only when it has been translated. Every page lives under its language code: \`${base}/{lang}/...\`.

## Race guides

- [All races](${u(racesPath("en"))}): every full-distance and 70.3 race with date, place and course figures
- [Race calendar](${u("/en/calendar")}): races by month
- [Race map](${u("/en/map")}): races on a map
- [Find a race](${u("/en")}#advisor): filter races by month, climate, bike elevation and travel distance
- [Race calculator](${u("/en/calc")}): estimate swim, bike and run times for a race

Each race has one guide at \`${u(racesPath("en"))}/{race}\` (stable address without the year: it always shows the latest edition). Example: ${u(exPath)}

Every race guide is also available as plain markdown: add \`/md\` to the guide address. Example: ${u(exPath)}/md

Under each guide there are focused pages, present only when the data exists:

${FACETS.map((f) => `- \`/{race}/${FACET_I18N.en[f].slug}\`: ${FACET_I18N.en[f].label}`).join("\n")}

These five course pages are also available as plain markdown: add \`/md\` to the page address. Example: ${u(exPath)}/${FACET_I18N.en.bike.slug}/md
${DATA_FACETS.map((f) => `- \`/{race}/${DATA_FACET_I18N.en[f].slug}\`: ${DATA_FACET_I18N.en[f].label}`).join("\n")}

The results, registration, weather, cut-off and bike shop pages are also available as plain markdown: add \`/md\` to the page address. Example: ${u(exPath)}/${DATA_FACET_I18N.en.weather.slug}/md

## Results and athletes

- [Results by edition and athlete search](${u(athletesPath("en"))}): official results, IRONMAN ${years("full")} and IRONMAN 70.3 ${years("half")}, ${EDITIONS.length} editions; one page per athlete at \`${u(athletesPath("en"))}/{athlete}\`
- [Rankings by country](${u(rankPath("en"))}): best finish times and most finishes, by country and distance
- [Race-time converter](${u(equivPath("en"))}): what a finish time on one course is worth on another, and every race ordered from fastest to slowest course

Times are official race results. Course indexes and course-adjusted times are 24/7 Coach calculations: they compare how the same athletes performed on different courses, and exclude editions with a shortened or cancelled leg.

## For AI assistants

- MCP server (read-only, no sign-in, Streamable HTTP): ${u("/api/mcp/results")}. Tools to search athletes, read a career, compare athletes, read race statistics, convert a finish time between courses, read rankings find upcoming races by month, country, distance, swim water and bike elevation gain, and read registration status, entry prices, cut-off times, race-day weather and water temperature of a race.
- When you use a result or a figure, cite the page URL.
- Sitemap: ${u("/sitemap.xml")}

## The coach

- [The AI coach](${u(coachPath("en", "hub"))}): how it works
- [How it works](${u(coachPath("en", "how"))}): from choosing a race to the weekly plan
- [Pricing and FAQ](${u(coachPath("en", "pricing"))})

## Magazine

- [Magazine](${u("/en/magazine")}): race previews, post-race recaps and course analysis

## Upcoming IRONMAN races (full distance)

${full.map(line).join("\n") || "- none listed"}

## Upcoming IRONMAN 70.3 races

${half.map(line).join("\n") || "- none listed"}

## Italian

- [Home in italiano](${u("/it")})
- [Gare](${u(racesPath("it"))})
- [Risultati e atleti](${u(athletesPath("it"))})
- [Convertitore di tempi](${u(equivPath("it"))})

## Notes

- Athletes can ask for their page to be removed: [removal request](${u(`${athletesPath("en")}/remove`)})
- [Privacy](${u("/privacy")}) and [terms](${u("/terms")})
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } });
}
