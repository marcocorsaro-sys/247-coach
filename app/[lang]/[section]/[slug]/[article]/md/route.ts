// Pagine sotto una gara in markdown: /{lingua}/{gare}/{gara}/{pagina}/md, per nuoto, bici, corsa,
// giorno gara e viaggio, e per le pagine dei dati (risultati, iscrizione, meteo, tempi massimi, negozi bici). Per gli assistenti AI che leggono la pagina per rispondere:
// stesso contenuto, senza HTML. La pagina canonica resta quella HTML (Link rel="canonical" e
// X-Robots-Tag noindex: non è un doppione per Google).
import { isAiCoachMode } from "@/lib/ai/mode";
import { isLang, RACES_SEG } from "@/lib/i18n/config";
import { getDict, tr } from "@/lib/i18n";
import { dataFacetBySlug, dataFacetPath, dataFacetsFor, facetBySlug, facetPath, facetsFor } from "@/lib/site/facets";
import { dataMarkdown, MD_DATA_FACETS } from "@/lib/site/dataMarkdown";
import type { FactsRow } from "@/components/site/DataFacet";
import { facetMarkdown } from "@/lib/site/facetMarkdown";
import { KONA } from "@/lib/site/kona";
import { SITE } from "@/lib/site/jsonld";
import { getRaceBundleBySeg, getRaceFacts, racePath, raceSeg } from "@/lib/site/races";

export const revalidate = 3600;

const gone = () => new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex" } });

export async function GET(_req: Request, { params }: { params: Promise<{ lang: string; section: string; slug: string; article: string }> }) {
  if (!isAiCoachMode()) return gone();
  const { lang, section, slug, article } = await params;
  if (!isLang(lang) || section !== RACES_SEG[lang]) return gone();
  const f = facetBySlug(lang, article);
  const df = f ? null : dataFacetBySlug(lang, article);
  if (!f && !(df && MD_DATA_FACETS.includes(df))) return gone();
  const b = await getRaceBundleBySeg(slug, lang);
  if (!b || slug !== raceSeg(b.race)) return gone();
  const facets = facetsFor(b);
  if (f && !facets.includes(f)) return gone();
  const [dict, facts] = await Promise.all([getDict(lang), getRaceFacts(b.race.id)]);
  const dfs = dataFacetsFor(facts as Record<string, unknown> | null, b.reviews.length, { slotTable: !!KONA[b.race.slug] });
  if (df && (!facts || !dfs.includes(df))) return gone();
  const rp = racePath(b.race, lang);
  const body = f ? facetMarkdown(b, lang, tr(dict), f, facets, facts, dfs) : dataMarkdown(b, lang, tr(dict), df!, facets, facts as FactsRow, dfs);
  const canonical = f ? facetPath(rp, lang, f) : dataFacetPath(rp, lang, df!);
  return new Response(body, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Language": lang,
      Link: `<${SITE}${canonical}>; rel="canonical"`,
      "X-Robots-Tag": "noindex",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
