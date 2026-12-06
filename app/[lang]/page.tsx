import type { Metadata } from "next";
import { orgLd, websiteLd } from "@/lib/site/jsonld";
import { notFound } from "next/navigation";
import { isAiCoachMode } from "@/lib/ai/mode";
import { isLang, LANGS, sitePath } from "@/lib/i18n/config";
import { SEO_TXT, allLangAlternates, social } from "@/lib/site/raceSeo";
import { getDict, tr } from "@/lib/i18n";
import { listRaces } from "@/lib/site/races";
import Landing from "@/components/site/Landing";

export const revalidate = 3600;
type Props = { params: Promise<{ lang: string }> };

export function generateStaticParams() {
  return isAiCoachMode() ? LANGS.map((lang) => ({ lang })) : [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  const t = tr(await getDict(lang));
  // Il titolo dice che cos'è il sito (guida gare + coach AI); lo slogan resta nell'H1 e nell'anteprima social.
  const title = `24/7 Coach · ${SEO_TXT[lang].homeTitle}`;
  return {
    title,
    description: t("hero.lead"),
    alternates: allLangAlternates(lang, (l) => sitePath(l)),
    ...social({ title, description: `${t("hero.h1a")} ${t("hero.h1b")} ${t("hero.lead")}`, url: sitePath(lang), lang }),
  };
}

export default async function LangHome({ params }: Props) {
  const { lang } = await params;
  if (!isAiCoachMode() || !isLang(lang)) notFound();
  // Il sito si vede sempre, anche da loggati (dall'app si torna qui col link "← Sito";
  // chi digita 247coachai.com da loggato entra invece direttamente nell'app).
  const races = await listRaces(lang);
  const ld = [orgLd(), websiteLd(lang)];
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <Landing races={races} lang={lang} />
    </>
  );
}
