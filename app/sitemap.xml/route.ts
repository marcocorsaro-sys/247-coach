// Indice delle sitemap: un file per tipo di contenuto (vedi app/sitemaps/_lib/build.ts). È l'unico
// indirizzo da dare a Google Search Console e a Bing. I file delle pagine atleta entrano
// nell'indice solo con ATHLETES_IN_INDEX (oggi spento: prima il nucleo del sito).
import { ATHLETES_IN_INDEX, CHILD_NAMES, SITEMAPS_ON, athleteSitemapPages, indexXml, xmlResponse } from "../sitemaps/_lib/build";

// Dipende dal numero di atleti nel database: si calcola alla richiesta (e resta in cache un'ora
// sulla rete di Vercel), non durante la pubblicazione.
export const dynamic = "force-dynamic";

export async function GET() {
  if (!SITEMAPS_ON) return new Response("not found", { status: 404 });
  const pages = ATHLETES_IN_INDEX ? await athleteSitemapPages() : 0;
  return xmlResponse(indexXml([
    ...CHILD_NAMES.map((n) => ({ path: `/sitemaps/${n}.xml` })),
    ...Array.from({ length: pages }, (_, i) => ({ path: `/athletes-sitemap/${i}` })),
  ]));
}
