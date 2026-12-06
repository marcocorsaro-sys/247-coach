// Classifica per paese e distanza: /{lang}/athletes/rankings/{paese}/{distanza} (segmento "athletes"). Il codice è in components/site/AthletePages.
import type { Metadata } from "next";
import { RankRoutePage, rankRouteMetadata } from "@/components/site/AthletePages";

type Props = { params: Promise<{ lang: string; slug: string; edition: string; extra: string }>; searchParams: Promise<Record<string, string | undefined>> };
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> { const p = await params; return rankRouteMetadata(p.lang, p.edition, p.extra, await searchParams); }
export default async function Page({ params, searchParams }: Props) {
  const p = await params;
  return <RankRoutePage lang={p.lang} seg="athletes" seg0={p.slug} country={p.edition} metric={p.extra} sp={await searchParams} />;
}
