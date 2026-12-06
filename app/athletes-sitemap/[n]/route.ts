// Sitemap delle pagine atleta: /athletes-sitemap/0, /1, ... Solo gli atleti che superano la regola
// di qualità (isIndexableAthlete in lib/site/athletes.ts), un file per lettera iniziale, in inglese
// e in italiano. I file sono elencati in /sitemap.xml; /athletes-sitemap/index resta disponibile
// (stesso elenco, solo atleti) per chi lo aveva già registrato.
// Niente hreflang qui: le schede atleta lo dichiarano già nella pagina. Niente lastmod: la riga
// dell'atleta non ha una data di aggiornamento.
import { SITEMAPS_ON, absUrl, athleteSitemapPages, athleteSitemapSlugs, indexXml, xmlEsc, xmlResponse } from "@/app/sitemaps/_lib/build";
import { athletePath } from "@/lib/site/athletes";

export const revalidate = 86400;
const DAY = 86400;

export async function GET(_req: Request, { params }: { params: Promise<{ n: string }> }) {
  if (!SITEMAPS_ON) return new Response("not found", { status: 404 });
  const { n } = await params;
  if (n === "index") {
    const pages = await athleteSitemapPages();
    return xmlResponse(indexXml(Array.from({ length: pages }, (_, i) => ({ path: `/athletes-sitemap/${i}` }))), DAY);
  }
  if (!/^\d{1,3}$/.test(n)) return new Response("not found", { status: 404 });
  // oltre l'ultimo file: non esiste (prima rispondeva 200 con un elenco vuoto)
  if (Number(n) >= (await athleteSitemapPages())) return new Response("not found", { status: 404 });
  const slugs = await athleteSitemapSlugs(Number(n));
  // lettura fallita: meglio "riprova più tardi" che un file vuoto o sbagliato in cache per un giorno
  if (!slugs) return new Response("temporarily unavailable", { status: 503, headers: { "Retry-After": "3600", "Cache-Control": "no-store" } });
  const urls = slugs.flatMap((s) => [`<url><loc>${xmlEsc(absUrl(athletePath("en", s)))}</loc></url>`, `<url><loc>${xmlEsc(absUrl(athletePath("it", s)))}</loc></url>`]);
  return xmlResponse(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>`, DAY);
}
