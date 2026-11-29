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
  return { title: `${ml(lang, "title")} · 24/7 Coach`, description: MAG[magLang(lang)].lead, alternates: { canonical: magPath(lang), languages: Object.fromEntries(LANGS.map((l) => [l, magPath(l)])) }, openGraph: { locale: OG_LOCALE[lang] } };
}

export default async function MagazinePage({ params }: Props) {
  if (!isAiCoachMode()) notFound();
  const { lang: l } = await params;
  if (!isLang(l)) notFound();
  const lang: Lang = l;
  return <MagazineFront lang={lang} t={tr(await getDict(lang))} />;
}
