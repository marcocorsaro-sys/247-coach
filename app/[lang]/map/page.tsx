import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isAiCoachMode } from "@/lib/ai/mode";
import { isLang, LANGS, LOCALE, OG_LOCALE, type Lang } from "@/lib/i18n/config";
import { getDict, tr } from "@/lib/i18n";
import { SiteFooter, SiteNav } from "@/components/site/SiteShell";
import { facetPath } from "@/lib/site/facets";
import WorldMap, { type MapRace } from "@/components/site/WorldMap";
import { SEASON, calendarPath, idxColor, mapPath, sFill, seasonLang, seasonRaces } from "@/lib/site/season";

export const revalidate = 3600;
type Props = { params: Promise<{ lang: string }> };
export function generateStaticParams() { return isAiCoachMode() ? [{ lang: "it" }, { lang: "en" }] : []; }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang: l } = await params;
  if (!isLang(l)) return {};
  const x = SEASON[seasonLang(l)];
  return { title: `${x.mapTitle} · 24/7 Coach`, description: x.mapLead, robots: l === "it" || l === "en" ? undefined : { index: false, follow: true }, alternates: { canonical: mapPath(l === "it" ? "it" : "en"), languages: { it: mapPath("it"), en: mapPath("en"), "x-default": mapPath("en") } }, openGraph: { locale: OG_LOCALE[l], title: x.mapTitle, description: x.mapLead } };
}

export default async function MapPage({ params }: Props) {
  if (!isAiCoachMode()) notFound();
  const { lang: l } = await params;
  if (!isLang(l)) notFound();
  const lang: Lang = l, x = SEASON[seasonLang(lang)];
  const t = tr(await getDict(lang));
  const races: MapRace[] = (await seasonRaces(lang, true)).filter((r) => r.lat != null && r.lon != null)
    .sort((a, b) => a.title.localeCompare(b.title))
    .map((r) => ({ slug: r.slug, title: r.title, href: r.href, date: r.date, cat: r.cat, country: r.country, idx: r.idx, color: idxColor(r.idx), lat: r.lat as number, lon: r.lon as number, swim: facetPath(r.href, lang, "swim"), bike: facetPath(r.href, lang, "bike"), run: facetPath(r.href, lang, "run") }));
  const alt = Object.fromEntries(LANGS.map((k) => [k, mapPath(k)]));
  return (
    <div className="ld">
      <SiteNav lang={lang} t={t} altPaths={alt} />
      <main>
        <div className="ld-rhead ld-chead"><div className="ld-wrap">
          <p className="mono">24/7 COACH · {sFill(x.n, { n: races.length })}</p>
          <h1 style={{ marginTop: 8 }}>{x.mapH1a} <em>{x.mapH1b}</em></h1>
          <p className="ld-lead">{x.mapLead}</p>
        </div></div>
        <section className="ld-sec"><div className="ld-wrap">
          <WorldMap races={races} x={x} locale={LOCALE[lang]} />
          <p className="note" style={{ marginTop: 14 }}>{x.courseNote}</p>
          <div className="ld-cta" style={{ marginTop: 18 }}><Link className="btn btn-primary" href={calendarPath(lang)}>{x.toCal}</Link></div>
        </div></section>
      </main>
      <SiteFooter t={t} lang={lang} />
    </div>
  );
}
