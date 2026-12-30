// Scheda gara in markdown: /{lingua}/{gare}/{gara}/md. Per gli assistenti AI che leggono la
// pagina per rispondere: stesso contenuto della scheda, senza HTML. La pagina canonica resta la
// scheda (intestazione Link rel="canonical" e X-Robots-Tag noindex: non è un doppione per Google).
import { isAiCoachMode } from "@/lib/ai/mode";
import { isLang, RACES_SEG } from "@/lib/i18n/config";
import { getDict, tr } from "@/lib/i18n";
import { dataFacetsFor } from "@/lib/site/facets";
import { KONA } from "@/lib/site/kona";
import { SITE } from "@/lib/site/jsonld";
import { getRaceBundleBySeg, getRaceFacts, racePath, raceSeg } from "@/lib/site/races";
import { raceMarkdown } from "@/lib/site/raceMarkdown";

export const revalidate = 3600;

const gone = () => new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex" } });

export async function GET(_req: Request, { params }: { params: Promise<{ lang: string; section: string; slug: string }> }) {
  if (!isAiCoachMode()) return gone();
  const { lang, section, slug } = await params;
  if (!isLang(lang) || section !== RACES_SEG[lang]) return gone();
  const b = await getRaceBundleBySeg(slug, lang);
  if (!b || slug !== raceSeg(b.race)) return gone();
  const [dict, facts] = await Promise.all([getDict(lang), getRaceFacts(b.race.id)]);
  const dfs = dataFacetsFor(facts as Record<string, unknown> | null, b.reviews.length, { slotTable: !!KONA[b.race.slug] });
  return new Response(raceMarkdown(b, lang, tr(dict), facts, dfs), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Language": lang,
      Link: `<${SITE}${racePath(b.race, lang)}>; rel="canonical"`,
      "X-Robots-Tag": "noindex",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
