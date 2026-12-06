import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isAiCoachMode } from "@/lib/ai/mode";
import { isLang, LANGS, OG_LOCALE, type Lang } from "@/lib/i18n/config";
import { getDict, tr } from "@/lib/i18n";
import { MagazineFront } from "@/components/site/Magazine";
import { MAG, magLang } from "@/lib/site/magazineDesk";
import { magPath, ml } from "@/lib/site/magazine-i18n";

export const revalidate = 1800;
type Props = { params: Promise<{ lang: string }> };

// alla build solo italiano e inglese: le altre lingue si generano alla prima visita
export function generateStaticParams() { return isAiCoachMode() ? [{ lang: "it" }, { lang: "en" }] : []; }
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  // titolo che dice cosa c'è (racconti di gara, risultati, anteprime) dove il testo esiste: inglese e italiano
  const x = MAG[magLang(lang)], title = lang === "en" || lang === "it" ? `${ml(lang, "title")}: ${x.seoTitle}` : `${ml(lang, "title")} · 24/7 Coach`;
  const description = lang === "en" || lang === "it" ? x.lead : ml(lang, "lead");
  return { title, description, alternates: { canonical: magPath(lang), languages: { ...Object.fromEntries(LANGS.map((l) => [l, magPath(l)])), "x-default": magPath("en") } }, openGraph: { locale: OG_LOCALE[lang], type: "website", title, description, images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "24/7 Coach" }] } };
}

export default async function MagazinePage({ params }: Props) {
  if (!isAiCoachMode()) notFound();
  const { lang: l } = await params;
  if (!isLang(l)) notFound();
  const lang: Lang = l;
  return <MagazineFront lang={lang} t={tr(await getDict(lang))} />;
}
