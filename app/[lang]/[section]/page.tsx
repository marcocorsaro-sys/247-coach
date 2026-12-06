import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { isAiCoachMode } from "@/lib/ai/mode";
import { isLang, LANGS, RACES_SEG, racesPath, type Lang } from "@/lib/i18n/config";
import { getDict, tr } from "@/lib/i18n";
import { listRaces, racePath } from "@/lib/site/races";
import { SITE, breadcrumbLd, collectionLd, orgLd } from "@/lib/site/jsonld";
import { SEO_TXT, allLangAlternates, brandTitle, raceName, seasonYearOf, slimRace, social } from "@/lib/site/raceSeo";
import { fillUi } from "@/lib/site/dataUi";
import { SiteFooter, SiteNav } from "@/components/site/SiteShell";
import RaceBrowser from "@/components/site/RaceBrowser";

export const revalidate = 3600;
type Props = { params: Promise<{ lang: string; section: string }> };

export function generateStaticParams() {
  return isAiCoachMode() ? LANGS.map((lang) => ({ lang, section: RACES_SEG[lang] })) : [];
}

function check(lang: string, section: string): Lang {
  if (!isLang(lang)) notFound();
  if (section !== RACES_SEG[lang]) permanentRedirect(racesPath(lang));
  return lang;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang: l, section } = await params;
  if (!isLang(l) || section !== RACES_SEG[l]) return {};
  const races = await listRaces();
  const year = seasonYearOf(races);
  const title = fillUi(SEO_TXT[l].listTitle, { year });
  const description = fillUi(SEO_TXT[l].listDesc, { year, n: races.length });
  return {
    title: brandTitle(title),
    description,
    alternates: allLangAlternates(l, racesPath),
    ...social({ title, description, url: racesPath(l), lang: l }),
  };
}

export default async function RacesPage({ params }: Props) {
  if (!isAiCoachMode()) notFound();
  const { lang: l, section } = await params;
  const lang = check(l, section);
  const dict = await getDict(lang);
  const t = tr(dict);
  const races = await listRaces(lang);
  const year = seasonYearOf(races);
  const alt = Object.fromEntries(LANGS.map((x) => [x, racesPath(x)]));
  const ld = [
    orgLd(),
    collectionLd({ url: racesPath(lang), name: fillUi(SEO_TXT[lang].listTitle, { year }), description: fillUi(SEO_TXT[lang].listDesc, { year, n: races.length }), lang }),
    { "@context": "https://schema.org", "@type": "ItemList", "@id": `${SITE}${racesPath(lang)}#races`, name: fillUi(SEO_TXT[lang].listTitle, { year }), numberOfItems: races.length,
      itemListElement: races.map((r, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE}${racePath(r, lang)}`, name: `${raceName(r)} ${r.race_date?.slice(0, 4) ?? ""}`.trim() })) },
    breadcrumbLd([{ name: "24/7 Coach", url: `/${lang}` }, { name: t("nav.races"), url: racesPath(lang) }]),
  ];
  return (
    <div className="ld">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <SiteNav lang={lang} t={t} active="gare" altPaths={alt} />
      <main>
        <div className="ld-rhead">
          <div className="ld-wrap">
            <p className="mono">{t("races.kicker", { year })}</p>
            <h1 style={{ marginTop: 8 }}>{t("races.h1a")} <em>{t("races.h1b")}</em></h1>
            <p className="ld-lead">{t("races.lead")}</p>
          </div>
        </div>
        <section className="ld-sec" id="gare">
          <div className="ld-wrap">
            <h2 style={{ marginBottom: 18 }}>{fillUi(SEO_TXT[lang].listTitle, { year })}</h2>
            {races.length ? <RaceBrowser races={races.map(slimRace)} lang={lang} dict={dict} /> : <div className="ld-empty"><b>{t("races.loading")}</b>{t("races.loadingText")}</div>}
            <p className="note">{t("cal.note")}</p>
          </div>
        </section>
      </main>
      <SiteFooter t={t} lang={lang} />
    </div>
  );
}
